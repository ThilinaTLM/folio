/** Permanent deletion of trashed rows (empty trash, 30-day purge) and the orphaned-blob sweep. */
import { BUNDLE_CONTENT_TYPE, BundleManifestSchema } from '@folio/shared';
import { and, inArray, isNotNull, lt, sql, type SQL } from 'drizzle-orm';
import { files, folders, shares, users } from '../db/schema.ts';
import type { Bindings } from '../env.ts';
import { makeDb, type Db } from '../lib/db.ts';
import { mapConstraint } from '../lib/tree.ts';
import { contentKey, deletePrefix } from './blobs.ts';

export const TRASH_DAYS = 30;
const ORPHAN_GRACE_MS = 3600_000;

/** Delete trashed rows (all of an owner's, and/or older than `before`). Bumps each affected owner's rev once. */
export async function purgeDeleted(
  env: Bindings,
  db: Db,
  opts: { ownerId?: string; before?: string; batchId?: string },
): Promise<{ deleted: number; rev: Map<string, number> }> {
  const cond = (t: typeof files | typeof folders): SQL => {
    const parts: SQL[] = [isNotNull(t.deletedAt)];
    if (opts.ownerId) parts.push(sql`${t.ownerId} = ${opts.ownerId}`);
    if (opts.before) parts.push(lt(t.deletedAt, opts.before));
    if (opts.batchId) parts.push(sql`${t.trashBatchId} = ${opts.batchId}`);
    return and(...parts)!;
  };
  const fileRows = await db
    .select({ id: files.id, owner: files.ownerId })
    .from(files)
    .where(cond(files));
  const folderRows = await db
    .select({ id: folders.id, owner: folders.ownerId })
    .from(folders)
    .where(cond(folders));
  const owners = new Set([...fileRows, ...folderRows].map((r) => r.owner));
  const rev = new Map<string, number>();
  if (!owners.size) return { deleted: 0, rev };
  const stmts = [
    db
      .delete(shares)
      .where(
        sql`${shares.targetId} IN (SELECT id FROM files WHERE ${cond(files)} UNION SELECT id FROM folders WHERE ${cond(folders)})`,
      ),
    db.delete(files).where(cond(files)),
    db.delete(folders).where(cond(folders)),
    ...[...owners].map((o) =>
      db
        .update(users)
        .set({ treeRev: sql`${users.treeRev} + 1` })
        .where(sql`${users.id} = ${o}`)
        .returning({ id: users.id, rev: users.treeRev }),
    ),
  ];
  let res: unknown[];
  try {
    res = (await db.batch(
      stmts as unknown as [(typeof stmts)[0], ...(typeof stmts)[number][]],
    )) as unknown[];
  } catch (e) {
    throw mapConstraint(e);
  }
  for (const r of res.slice(3) as { id: string; rev: number }[][])
    if (r[0]) rev.set(r[0].id, r[0].rev);
  for (const f of fileRows) await deletePrefix(env, `files/${f.id}/`).catch(() => {});
  return { deleted: fileRows.length + folderRows.length, rev };
}

/** Remove blobs no `files` row points at (failed writes, replaced content, deleted users). */
export async function cleanOrphans(env: Bindings, db: Db, now = Date.now()): Promise<number> {
  let removed = 0;
  let cursor: string | undefined;
  const rows = new Map<string, { hash: string; contentType: string } | null>();
  const manifests = new Map<string, Set<string> | null>();
  do {
    const page = await env.BUCKET.list({ prefix: 'files/', cursor, limit: 1000 });
    const ids = [...new Set(page.objects.map((o) => o.key.split('/')[1]!))].filter(
      (id) => !rows.has(id),
    );
    for (let i = 0; i < ids.length; i += 90) {
      const chunk = ids.slice(i, i + 90);
      const found = await db
        .select({ id: files.id, hash: files.hash, contentType: files.contentType })
        .from(files)
        .where(inArray(files.id, chunk));
      const map = new Map(found.map((f) => [f.id, f]));
      for (const id of chunk) rows.set(id, map.get(id) ?? null);
    }
    const doomed: string[] = [];
    for (const o of page.objects) {
      if (now - o.uploaded.getTime() < ORPHAN_GRACE_MS) continue;
      const [, id, kind, name] = o.key.split('/');
      const row = rows.get(id!);
      let orphan = !row;
      if (row && kind === 'c') orphan = name !== row.hash;
      else if (row && kind === 'assets') {
        if (row.contentType !== BUNDLE_CONTENT_TYPE) orphan = true;
        else {
          if (!manifests.has(id!)) {
            const m = await env.BUCKET.get(contentKey(id!, row.hash));
            const parsed = m
              ? BundleManifestSchema.safeParse(await m.json().catch(() => null))
              : null;
            manifests.set(
              id!,
              parsed?.success ? new Set(Object.values(parsed.data).map((e) => e.sha256)) : null,
            );
          }
          const set = manifests.get(id!);
          orphan = !!set && !set.has(name!);
        }
      } else if (row && kind !== 'c') orphan = true;
      if (orphan) doomed.push(o.key);
    }
    if (doomed.length) {
      await env.BUCKET.delete(doomed);
      removed += doomed.length;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return removed;
}

export async function runCron(
  env: Bindings,
  now = Date.now(),
): Promise<{ purged: number; orphans: number }> {
  const db = makeDb(env.DB);
  const before = new Date(now - TRASH_DAYS * 86400_000).toISOString();
  const { deleted } = await purgeDeleted(env, db, { before });
  const orphans = await cleanOrphans(env, db, now);
  return { purged: deleted, orphans };
}
