/** Shared tree queries: name checks, subtree/ancestor walks, the tree-rev bump. */
import { and, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { files, folders, users, type FolderRow } from '../db/schema.ts';
import type { Db } from './db.ts';
import { err, notFound } from './http.ts';
import { isId } from '@folio/shared';

/** SQL sub-select of every live folder id at or below `rootId`. */
export const subtreeIds = (rootId: string): SQL =>
  sql`(WITH RECURSIVE sub(id) AS (SELECT id FROM folders WHERE id = ${rootId} UNION ALL SELECT f.id FROM folders f JOIN sub ON f.parent_id = sub.id WHERE f.deleted_at IS NULL) SELECT id FROM sub)`;

/** A live folder owned by `ownerId`, or 404. */
export async function liveFolder(db: Db, ownerId: string, id: string): Promise<FolderRow> {
  const row = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, id), eq(folders.ownerId, ownerId), isNull(folders.deletedAt)))
    .get();
  if (!row) throw notFound('Folder not found');
  return row;
}

/** 409 `name_conflict` if `name` is used by a live file or folder in `parentId` (other than `exceptId`). */
export async function assertNameFree(
  db: Db,
  parentId: string,
  name: string,
  exceptId?: string,
): Promise<void> {
  const row = await db.get<{ x: number }>(sql`
    SELECT 1 AS x FROM folders WHERE parent_id = ${parentId} AND name = ${name} AND deleted_at IS NULL AND id != ${exceptId ?? ''}
    UNION ALL
    SELECT 1 AS x FROM files WHERE folder_id = ${parentId} AND name = ${name} AND deleted_at IS NULL AND id != ${exceptId ?? ''}
    LIMIT 1`);
  if (row) throw err('name_conflict', `"${name}" already exists in this folder`, { name });
}

/** Names of live children (files and folders) of a folder. */
export async function childNames(db: Db, parentId: string): Promise<string[]> {
  const rows = await db.all<{ name: string }>(sql`
    SELECT name FROM folders WHERE parent_id = ${parentId} AND deleted_at IS NULL
    UNION ALL SELECT name FROM files WHERE folder_id = ${parentId} AND deleted_at IS NULL`);
  return rows.map((r) => r.name);
}

/** Is `folderId` equal to or below `ancestorId` (live folders only)? */
export async function isInSubtree(db: Db, ancestorId: string, folderId: string): Promise<boolean> {
  const row = await db.get<{ x: number }>(sql`
    WITH RECURSIVE up(id, parent_id) AS (
      SELECT id, parent_id FROM folders WHERE id = ${folderId} AND deleted_at IS NULL
      UNION ALL SELECT f.id, f.parent_id FROM folders f JOIN up ON f.id = up.parent_id WHERE f.deleted_at IS NULL)
    SELECT 1 AS x FROM up WHERE id = ${ancestorId} LIMIT 1`);
  return !!row;
}

/** Fails with 409 `cycle` when moving/copying `folderId` under `newParentId` (itself or a descendant). */
export async function assertNoCycle(db: Db, folderId: string, newParentId: string): Promise<void> {
  if (await isInSubtree(db, folderId, newParentId))
    throw err('cycle', 'A folder cannot be moved into itself or its subfolders');
}

/** The statement that bumps the owner's tree revision; last in every tree-changing batch. */
export const bumpRev = (db: Db, ownerId: string) =>
  db
    .update(users)
    .set({ treeRev: sql`${users.treeRev} + 1` })
    .where(eq(users.id, ownerId))
    .returning({ rev: users.treeRev });

type BatchArg = Parameters<Db['batch']>[0][number];

/** Run `stmts` plus the rev bump in one D1 batch; returns the new revision. Maps constraint errors to 409s. */
export async function commit(db: Db, ownerId: string, stmts: BatchArg[]): Promise<number> {
  try {
    const res = (await db.batch([...stmts, bumpRev(db, ownerId)] as unknown as [
      BatchArg,
      ...BatchArg[],
    ])) as unknown[];
    const last = res.at(-1) as { rev: number }[];
    return last[0]!.rev;
  } catch (e) {
    throw mapConstraint(e);
  }
}

export function mapConstraint(e: unknown): unknown {
  const msg =
    e instanceof Error ? `${e.message} ${(e.cause as Error | undefined)?.message ?? ''}` : '';
  if (/UNIQUE constraint failed: (files|folders)\.id/.test(msg))
    return err('id_conflict', 'That id is already in use');
  if (/UNIQUE constraint failed/.test(msg))
    return err('name_conflict', 'That name is already in use in this folder');
  return e;
}

export async function currentRev(db: Db, ownerId: string): Promise<number> {
  const row = await db
    .select({ rev: users.treeRev })
    .from(users)
    .where(eq(users.id, ownerId))
    .get();
  return row?.rev ?? 0;
}

/** 400 for a malformed client id, 409 `id_conflict` if the id exists already. */
export async function checkNewId(db: Db, prefix: 'd' | 'f', id: string | undefined): Promise<void> {
  if (id === undefined) return;
  if (!isId(prefix, id)) throw err('bad_request', `Malformed id (expected ${prefix}_ + ULID)`);
  const table = prefix === 'd' ? folders : files;
  const row = await db.select({ id: table.id }).from(table).where(eq(table.id, id)).get();
  if (row) throw err('id_conflict', 'That id is already in use', { id });
}
