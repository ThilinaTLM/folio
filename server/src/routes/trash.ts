import {
  TrashBatchIdSchema,
  uniqueName,
  type EmptyTrashResponse,
  type RestoreResponse,
  type TrashEntryDto,
  type TrashListResponse,
} from '@folio/shared';
import { and, eq, isNotNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { files, folders, type FileRow, type FolderRow } from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import { fileItem, folderItem } from '../lib/dto.ts';
import { json, noContent, notFound } from '../lib/http.ts';
import { requireUser } from '../lib/session.ts';
import { childNames, commit } from '../lib/tree.ts';
import { purgeDeleted } from '../services/purge.ts';

export const trash = new Hono<AppEnv>();
trash.use('*', requireUser);

trash.get('/', async (c) => {
  const db = c.var.db;
  const owner = c.var.user.id;
  const [dFolders, dFiles, allFolders] = await db.batch([
    db
      .select()
      .from(folders)
      .where(and(eq(folders.ownerId, owner), isNotNull(folders.deletedAt))),
    db
      .select()
      .from(files)
      .where(and(eq(files.ownerId, owner), isNotNull(files.deletedAt))),
    db
      .select({
        id: folders.id,
        parentId: folders.parentId,
        name: folders.name,
        batch: folders.trashBatchId,
      })
      .from(folders)
      .where(eq(folders.ownerId, owner)),
  ]);
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  const dirPath = (id: string | null): string => {
    const names: string[] = [];
    for (let cur = id ? byId.get(id) : undefined; cur && cur.parentId; cur = byId.get(cur.parentId))
      names.unshift(cur.name);
    return '/' + names.join('/');
  };
  const counts = new Map<string, number>();
  for (const r of [...dFolders, ...dFiles])
    counts.set(r.trashBatchId!, (counts.get(r.trashBatchId!) ?? 0) + 1);
  const entries: TrashEntryDto[] = [];
  for (const f of dFolders) {
    // a batch root: its parent is not trashed in the same batch
    if (byId.get(f.parentId!)?.batch === f.trashBatchId) continue;
    entries.push({
      item: folderItem(f),
      original_path: dirPath(f.parentId),
      batch_id: f.trashBatchId as TrashEntryDto['batch_id'],
      count: counts.get(f.trashBatchId!)!,
      deleted_at: f.deletedAt!,
    });
  }
  for (const f of dFiles) {
    if (byId.get(f.folderId)?.batch === f.trashBatchId) continue;
    entries.push({
      item: fileItem(f),
      original_path: dirPath(f.folderId),
      batch_id: f.trashBatchId as TrashEntryDto['batch_id'],
      count: counts.get(f.trashBatchId!)!,
      deleted_at: f.deletedAt!,
    });
  }
  entries.sort((a, b) => (a.deleted_at < b.deleted_at ? 1 : a.deleted_at > b.deleted_at ? -1 : 0));
  const body: TrashListResponse = { entries };
  return json(c, body);
});

trash.post('/:id/restore', async (c) => {
  const db = c.var.db;
  const owner = c.var.user.id;
  const id = c.req.param('id');
  let batch: string | null = null;
  if (TrashBatchIdSchema.safeParse(id).success) batch = id;
  else {
    const f = await db
      .select()
      .from(files)
      .where(and(eq(files.id, id), eq(files.ownerId, owner), isNotNull(files.deletedAt)))
      .get();
    const d = f
      ? undefined
      : await db
          .select()
          .from(folders)
          .where(and(eq(folders.id, id), eq(folders.ownerId, owner), isNotNull(folders.deletedAt)))
          .get();
    batch = f?.trashBatchId ?? d?.trashBatchId ?? null;
  }
  if (!batch) throw notFound('Nothing to restore');
  const [bFolders, bFiles, allFolders] = await db.batch([
    db
      .select()
      .from(folders)
      .where(
        and(
          eq(folders.ownerId, owner),
          eq(folders.trashBatchId, batch),
          isNotNull(folders.deletedAt),
        ),
      ),
    db
      .select()
      .from(files)
      .where(
        and(eq(files.ownerId, owner), eq(files.trashBatchId, batch), isNotNull(files.deletedAt)),
      ),
    db.select().from(folders).where(eq(folders.ownerId, owner)),
  ]);
  const inBatch = new Set(bFolders.map((f) => f.id));
  const rootFolder = bFolders.find((f) => !inBatch.has(f.parentId!));
  const rootFile = bFiles.find((f) => !inBatch.has(f.folderId));
  const root: FolderRow | FileRow | undefined = rootFolder ?? rootFile;
  if (!root) throw notFound('Nothing to restore');
  const isFolder = !!rootFolder;
  const origParent = isFolder ? rootFolder!.parentId! : rootFile!.folderId;
  const parent = allFolders.find((f) => f.id === origParent);
  const toRoot = !parent || !!parent.deletedAt;
  const destParent = toRoot ? c.var.user.rootFolderId : origParent;
  const taken = await childNames(db, destParent);
  const name = uniqueName(taken, root.name, 'restored');
  const moved = toRoot || name !== root.name;

  const stmts = [];
  if (moved) {
    // while still trashed: the partial unique index ignores it
    stmts.push(
      isFolder
        ? db.update(folders).set({ parentId: destParent, name }).where(eq(folders.id, root.id))
        : db.update(files).set({ folderId: destParent, name }).where(eq(files.id, root.id)),
    );
  }
  stmts.push(
    db
      .update(files)
      .set({ deletedAt: null, trashBatchId: null })
      .where(and(eq(files.ownerId, owner), eq(files.trashBatchId, batch))),
    db
      .update(folders)
      .set({ deletedAt: null, trashBatchId: null })
      .where(and(eq(folders.ownerId, owner), eq(folders.trashBatchId, batch))),
  );
  const rev = await commit(db, owner, stmts);
  const restored = {
    ...root,
    name,
    ...(isFolder ? { parentId: destParent } : { folderId: destParent }),
    deletedAt: null,
    trashBatchId: null,
  };
  const body: RestoreResponse = {
    item: isFolder ? folderItem(restored as FolderRow) : fileItem(restored as FileRow),
    batch_id: batch as RestoreResponse['batch_id'],
    count: bFolders.length + bFiles.length,
    restored_to_root: toRoot,
  };
  return json(c, body, 200, rev);
});

trash.delete('/', async (c) => {
  const { deleted, rev } = await purgeDeleted(c.env, c.var.db, { ownerId: c.var.user.id });
  const body: EmptyTrashResponse = { deleted };
  return json(c, body, 200, rev.get(c.var.user.id));
});

trash.delete('/:id', async (c) => {
  const db = c.var.db;
  const owner = c.var.user.id;
  const id = c.req.param('id');
  let batch: string | null = null;
  if (TrashBatchIdSchema.safeParse(id).success) batch = id;
  else {
    const f = await db
      .select()
      .from(files)
      .where(and(eq(files.id, id), eq(files.ownerId, owner), isNotNull(files.deletedAt)))
      .get();
    const d = f
      ? undefined
      : await db
          .select()
          .from(folders)
          .where(and(eq(folders.id, id), eq(folders.ownerId, owner), isNotNull(folders.deletedAt)))
          .get();
    batch = f?.trashBatchId ?? d?.trashBatchId ?? null;
  }
  if (!batch) throw notFound('Nothing in the trash with that id');
  const { deleted, rev } = await purgeDeleted(c.env, db, { ownerId: owner, batchId: batch });
  if (!deleted) throw notFound('Nothing in the trash with that id');
  return noContent(rev.get(owner));
});
