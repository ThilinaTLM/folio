/** Create/save/trash/copy for files and folders. Shared by the owner routes and the public (share) routes. */
import {
  BUNDLE_CONTENT_TYPE,
  defaultContentType,
  kindOf,
  newId,
  uniqueName,
  type CopyFolderBody,
  type CreateFolderBody,
  type FileKind,
  type Limits,
} from '@folio/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { files, folders, type FileRow, type FolderRow } from '../db/schema.ts';
import type { Bindings } from '../env.ts';
import type { Db } from '../lib/db.ts';
import { err, notFound, readLimited } from '../lib/http.ts';
import {
  assertNameFree,
  assertNoCycle,
  checkNewId,
  childNames,
  commit,
  liveFolder,
  subtreeIds,
} from '../lib/tree.ts';
import { nowIso, sha256Hex } from '../lib/util.ts';
import { contentKey, copyFileBlobs, deleteKeys, deletePrefix } from './blobs.ts';

export interface Ctx {
  env: Bindings;
  db: Db;
  limits: Limits;
}
export interface Actor {
  userId: string | null;
  shareId: string | null;
}

export async function liveFile(db: Db, ownerId: string, id: string): Promise<FileRow> {
  const row = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), eq(files.ownerId, ownerId), isNull(files.deletedAt)))
    .get();
  if (!row) throw notFound('File not found');
  return row;
}

// ---- folders --------------------------------------------------------------------------------

export async function createFolder(
  ctx: Ctx,
  ownerId: string,
  body: CreateFolderBody,
): Promise<{ row: FolderRow; rev: number }> {
  const { db } = ctx;
  await liveFolder(db, ownerId, body.parent_id);
  await checkNewId(db, 'd', body.id);
  await assertNameFree(db, body.parent_id, body.name);
  const now = nowIso();
  const row: FolderRow = {
    id: body.id ?? newId('d'),
    ownerId,
    parentId: body.parent_id,
    name: body.name,
    description: body.description ?? null,
    color: body.color ?? null,
    icon: body.icon ?? null,
    pinnedAt: null,
    sort: null,
    trashBatchId: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  const rev = await commit(db, ownerId, [db.insert(folders).values(row)]);
  return { row, rev };
}

/** Trash a folder with its whole subtree as one batch. */
export async function trashFolder(ctx: Ctx, ownerId: string, folder: FolderRow): Promise<number> {
  const { db } = ctx;
  if (!folder.parentId) throw err('forbidden', 'The root folder cannot be deleted');
  const batch = newId('t');
  const now = nowIso();
  // Files first: the folder statement flips deleted_at, which the subtree walk relies on.
  return commit(db, ownerId, [
    db
      .update(files)
      .set({ deletedAt: now, trashBatchId: batch })
      .where(and(isNull(files.deletedAt), sql`${files.folderId} IN ${subtreeIds(folder.id)}`)),
    db
      .update(folders)
      .set({ deletedAt: now, trashBatchId: batch })
      .where(and(isNull(folders.deletedAt), sql`${folders.id} IN ${subtreeIds(folder.id)}`)),
  ]);
}

export async function trashFile(ctx: Ctx, ownerId: string, file: FileRow): Promise<number> {
  return commit(ctx.db, ownerId, [
    ctx.db
      .update(files)
      .set({ deletedAt: nowIso(), trashBatchId: newId('t') })
      .where(and(eq(files.id, file.id), isNull(files.deletedAt))),
  ]);
}

// ---- files ----------------------------------------------------------------------------------

export interface CreateFileParams {
  id?: string;
  folderId: string;
  name: string;
  kind?: FileKind;
  req: Request;
  actor: Actor;
}

export async function createFile(
  ctx: Ctx,
  ownerId: string,
  p: CreateFileParams,
): Promise<{ row: FileRow; rev: number }> {
  const { db, env } = ctx;
  const kind = p.kind ?? kindOf(p.name);
  if (p.kind && p.kind !== 'file' && kindOf(p.name) !== p.kind) {
    throw err('kind_mismatch', `The name "${p.name}" does not match the kind "${p.kind}"`);
  }
  await liveFolder(db, ownerId, p.folderId);
  await checkNewId(db, 'f', p.id);
  await assertNameFree(db, p.folderId, p.name);
  const bytes = await readLimited(p.req, ctx.limits.max_file_bytes);
  const id = p.id ?? newId('f');
  const hash = await sha256Hex(bytes);
  const key = contentKey(id, hash);
  await env.BUCKET.put(key, bytes);
  const now = nowIso();
  const row: FileRow = {
    id,
    ownerId,
    folderId: p.folderId,
    name: p.name,
    kind,
    hash,
    size: bytes.byteLength,
    contentType: defaultContentType(kind, p.name),
    description: null,
    pinnedAt: null,
    trashBatchId: null,
    createdAt: now,
    updatedAt: now,
    updatedByUserId: p.actor.userId,
    updatedByShareId: p.actor.shareId,
    deletedAt: null,
  };
  try {
    const rev = await commit(db, ownerId, [db.insert(files).values(row)]);
    return { row, rev };
  } catch (e) {
    await deleteKeys(env, [key]);
    throw e;
  }
}

/** Last write wins. Returns `rev: undefined` when the hash is unchanged (nothing written). */
export async function saveContent(
  ctx: Ctx,
  ownerId: string,
  file: FileRow,
  req: Request,
  actor: Actor,
): Promise<{ row: FileRow; rev?: number; unchanged: boolean }> {
  const { db, env } = ctx;
  const bytes = await readLimited(req, ctx.limits.max_file_bytes);
  const hash = await sha256Hex(bytes);
  // A single-file save over a bundle replaces it; the bundle manifest's content type counts as a change.
  const wasBundle = file.contentType === BUNDLE_CONTENT_TYPE;
  if (hash === file.hash && !wasBundle) return { row: file, unchanged: true };
  const key = contentKey(file.id, hash);
  await env.BUCKET.put(key, bytes);
  const next: FileRow = {
    ...file,
    hash,
    size: bytes.byteLength,
    contentType: wasBundle ? defaultContentType(file.kind, file.name) : file.contentType,
    updatedAt: nowIso(),
    updatedByUserId: actor.userId,
    updatedByShareId: actor.shareId,
  };
  const rev = await commit(db, ownerId, [
    db
      .update(files)
      .set({
        hash: next.hash,
        size: next.size,
        contentType: next.contentType,
        updatedAt: next.updatedAt,
        updatedByUserId: next.updatedByUserId,
        updatedByShareId: next.updatedByShareId,
      })
      .where(and(eq(files.id, file.id), isNull(files.deletedAt))),
  ]);
  if (file.hash !== hash) await deleteKeys(env, [contentKey(file.id, file.hash)]); // best effort
  return { row: next, rev, unchanged: false };
}

export async function copyFile(
  ctx: Ctx,
  ownerId: string,
  src: FileRow,
  dest: { id?: string; folderId: string; name?: string },
  actor: Actor,
): Promise<{ row: FileRow; rev: number }> {
  const { db, env } = ctx;
  await liveFolder(db, ownerId, dest.folderId);
  await checkNewId(db, 'f', dest.id);
  const name = dest.name ?? uniqueName(await childNames(db, dest.folderId), src.name);
  await assertNameFree(db, dest.folderId, name);
  if (src.size > ctx.limits.max_file_bytes && src.contentType !== BUNDLE_CONTENT_TYPE) {
    throw err('file_too_large', 'File is too large', {
      limit: ctx.limits.max_file_bytes,
      size: src.size,
    });
  }
  const id = dest.id ?? newId('f');
  const now = nowIso();
  const written = await copyFileBlobs(
    env,
    src.id,
    id,
    src.hash,
    src.contentType === BUNDLE_CONTENT_TYPE,
  );
  const row: FileRow = {
    ...src,
    id,
    folderId: dest.folderId,
    name,
    pinnedAt: null,
    trashBatchId: null,
    createdAt: now,
    updatedAt: now,
    updatedByUserId: actor.userId,
    updatedByShareId: actor.shareId,
    deletedAt: null,
  };
  try {
    const rev = await commit(db, ownerId, [db.insert(files).values(row)]);
    return { row, rev };
  } catch (e) {
    await deleteKeys(env, written);
    throw e;
  }
}

const MAX_COPY_FILES = 400; // two R2 subrequests per file, and the Worker allows ~1000

export async function copyFolder(
  ctx: Ctx,
  ownerId: string,
  src: FolderRow,
  body: CopyFolderBody,
): Promise<{ folders: FolderRow[]; files: FileRow[]; rev: number }> {
  const { db, env } = ctx;
  if (!src.parentId) throw err('bad_request', 'The root folder cannot be copied');
  await liveFolder(db, ownerId, body.parent_id);
  await assertNoCycle(db, src.id, body.parent_id);
  await checkNewId(db, 'd', body.id);
  const name = body.name ?? uniqueName(await childNames(db, body.parent_id), src.name);
  await assertNameFree(db, body.parent_id, name);

  const subFolders = await db
    .select()
    .from(folders)
    .where(and(isNull(folders.deletedAt), sql`${folders.id} IN ${subtreeIds(src.id)}`))
    .all();
  const subFiles = await db
    .select()
    .from(files)
    .where(and(isNull(files.deletedAt), sql`${files.folderId} IN ${subtreeIds(src.id)}`))
    .all();
  if (subFiles.length > MAX_COPY_FILES) {
    throw err('bad_request', `Too many files to copy in one request (limit ${MAX_COPY_FILES})`, {
      limit: MAX_COPY_FILES,
      count: subFiles.length,
    });
  }

  const now = nowIso();
  const idMap = new Map<string, string>();
  for (const f of subFolders)
    idMap.set(f.id, f.id === src.id ? (body.id ?? newId('d')) : newId('d'));
  const newFolders: FolderRow[] = subFolders.map((f) => ({
    ...f,
    id: idMap.get(f.id)!,
    parentId: f.id === src.id ? body.parent_id : idMap.get(f.parentId!)!,
    name: f.id === src.id ? name : f.name,
    pinnedAt: f.id === src.id ? null : f.pinnedAt,
    trashBatchId: null,
    createdAt: now,
    updatedAt: now,
  }));
  // parents before children: the top folder first, then by depth (stable for the response)
  newFolders.sort((a, b) => (a.id === idMap.get(src.id) ? -1 : b.id === idMap.get(src.id) ? 1 : 0));

  const written: string[] = [];
  const newFiles: FileRow[] = [];
  try {
    for (const f of subFiles) {
      const id = newId('f');
      written.push(
        ...(await copyFileBlobs(env, f.id, id, f.hash, f.contentType === BUNDLE_CONTENT_TYPE)),
      );
      newFiles.push({
        ...f,
        id,
        folderId: idMap.get(f.folderId)!,
        pinnedAt: null,
        trashBatchId: null,
        createdAt: now,
        updatedAt: now,
        updatedByUserId: ownerId,
        updatedByShareId: null,
      });
    }
    const stmts = [];
    for (let i = 0; i < newFolders.length; i += 7)
      stmts.push(db.insert(folders).values(newFolders.slice(i, i + 7)));
    for (let i = 0; i < newFiles.length; i += 5)
      stmts.push(db.insert(files).values(newFiles.slice(i, i + 5)));
    const rev = await commit(db, ownerId, stmts);
    return { folders: newFolders, files: newFiles, rev };
  } catch (e) {
    await deleteKeys(env, written);
    throw e;
  }
}

/** Permanently remove file rows' blobs (rows must be deleted by the caller). */
export async function deleteFileBlobs(env: Bindings, fileIds: string[]): Promise<void> {
  for (const id of fileIds) await deletePrefix(env, `files/${id}/`).catch(() => {});
}
