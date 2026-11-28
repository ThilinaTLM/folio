/** Guest access through a share token. No cookies, no CSRF (the token is the credential). */
import {
  BundleManifestSchema,
  CreateFileQuerySchema,
  CreateFolderBodySchema,
  FileIdSchema,
  FolderIdSchema,
  SHARE_TOKEN_PREFIX,
  splitPath,
  type PublicShareResponse,
} from '@folio/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  files,
  folders,
  shares,
  type FileRow,
  type FolderRow,
  type ShareRow,
} from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import type { Db } from '../lib/db.ts';
import { fileDto, fileItem, folderDto, folderItem, shareActive } from '../lib/dto.ts';
import { err, json, jsonBody, noContent, notFound, parseWith, queryOf } from '../lib/http.ts';
import { isInSubtree, subtreeIds } from '../lib/tree.ts';
import { sha256Hex } from '../lib/util.ts';
import { commitBundle, assertHtmlFile } from '../services/bundle.ts';
import {
  createFile,
  createFolder,
  saveContent,
  trashFile,
  trashFolder,
  type Ctx,
} from '../services/files.ts';
import { rawUrlFor } from '../services/rawurl.ts';
import { contentResponse } from './files.ts';
import { readJson } from './bundles.ts';

export const publicRoutes = new Hono<AppEnv>();

interface Resolved {
  share: ShareRow;
  owner: string;
  /** The shared folder or file row (live). */
  folder?: FolderRow;
  file?: FileRow;
}

/** Unknown, revoked, expired and trashed shares are all the same 404. */
async function resolve(db: Db, token: string): Promise<Resolved> {
  if (!token.startsWith(SHARE_TOKEN_PREFIX)) throw notFound();
  const share = await db
    .select()
    .from(shares)
    .where(eq(shares.tokenHash, await sha256Hex(token)))
    .get();
  if (!share || !shareActive(share)) throw notFound();
  if (share.targetType === 'folder') {
    const folder = await db
      .select()
      .from(folders)
      .where(and(eq(folders.id, share.targetId), isNull(folders.deletedAt)))
      .get();
    if (!folder) throw notFound();
    return { share, owner: share.ownerId, folder };
  }
  const file = await db
    .select()
    .from(files)
    .where(and(eq(files.id, share.targetId), isNull(files.deletedAt)))
    .get();
  if (!file) throw notFound();
  return { share, owner: share.ownerId, file };
}

const ctxOf = (c: { env: AppEnv['Bindings']; var: AppEnv['Variables'] }): Ctx => ({
  env: c.env,
  db: c.var.db,
  limits: c.var.limits,
});
const actorOf = (r: Resolved) => ({ userId: null, shareId: r.share.id });

async function scopedFile(db: Db, r: Resolved, id: string): Promise<FileRow> {
  const file = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), isNull(files.deletedAt)))
    .get();
  if (!file || file.ownerId !== r.owner) throw notFound();
  if (r.file) {
    if (r.file.id !== file.id) throw notFound();
  } else if (!(await isInSubtree(db, r.folder!.id, file.folderId))) throw notFound();
  return file;
}

function needEdit(r: Resolved) {
  if (r.share.permission !== 'edit') throw err('forbidden', 'This link is view-only');
}
function needFolderShare(r: Resolved) {
  if (!r.folder) throw err('forbidden', 'This link shares a single file');
}

publicRoutes.use('*', async (c, next) => {
  await next();
  c.header('Referrer-Policy', 'no-referrer');
});

publicRoutes.get('/:token', async (c) => {
  const db = c.var.db;
  const r = await resolve(db, c.req.param('token'));
  const info = {
    permission: r.share.permission,
    target_type: r.share.targetType,
    expires_at: r.share.expiresAt,
    label: r.share.label,
  };
  if (r.file) {
    const body: PublicShareResponse = { share: info, target: fileItem(r.file) };
    return json(c, body);
  }
  const root = r.folder!;
  const subFolders = await db
    .select()
    .from(folders)
    .where(and(isNull(folders.deletedAt), sql`${folders.id} IN ${subtreeIds(root.id)}`));
  const subFiles = await db
    .select()
    .from(files)
    .where(and(isNull(files.deletedAt), sql`${files.folderId} IN ${subtreeIds(root.id)}`));
  const body: PublicShareResponse = {
    share: info,
    target: folderItem(root, { asRoot: true }),
    tree: {
      folders: subFolders.filter((f) => f.id !== root.id).map((f) => folderDto(f)),
      files: subFiles.map(fileDto),
    },
  };
  const path = c.req.query('path');
  if (path !== undefined && path !== '') {
    const segs = splitPath(path);
    if (!segs.length) return json(c, body);
    // walk the folder segments with a recursive CTE, then look the last segment up as folder or file
    const dirs = segs.slice(0, -1);
    let parentId = root.id;
    if (dirs.length) {
      const hit = await db.get<{ id: string }>(sql`
        WITH RECURSIVE seg(i, name) AS (SELECT CAST(key AS INTEGER), value FROM json_each(${JSON.stringify(dirs)})),
        walk(i, id) AS (
          SELECT 0, ${root.id}
          UNION ALL
          SELECT walk.i + 1, f.id FROM walk JOIN seg ON seg.i = walk.i
            JOIN folders f ON f.parent_id = walk.id AND f.name = seg.name AND f.deleted_at IS NULL)
        SELECT id FROM walk WHERE i = ${dirs.length}`);
      if (!hit) throw notFound();
      parentId = hit.id;
    }
    const last = segs.at(-1)!;
    const f = await db
      .select()
      .from(folders)
      .where(and(eq(folders.parentId, parentId), eq(folders.name, last), isNull(folders.deletedAt)))
      .get();
    const fi = f
      ? null
      : await db
          .select()
          .from(files)
          .where(and(eq(files.folderId, parentId), eq(files.name, last), isNull(files.deletedAt)))
          .get();
    if (!f && !fi) throw notFound();
    body.resolved = f ? folderItem(f) : fileItem(fi!);
  }
  return json(c, body);
});

publicRoutes.get('/:token/files/:id/content', async (c) => {
  const r = await resolve(c.var.db, c.req.param('token'));
  const file = await scopedFile(c.var.db, r, parseWith(FileIdSchema, c.req.param('id')));
  return contentResponse(c, file);
});

publicRoutes.put('/:token/files/:id/content', async (c) => {
  const r = await resolve(c.var.db, c.req.param('token'));
  const file = await scopedFile(c.var.db, r, parseWith(FileIdSchema, c.req.param('id')));
  needEdit(r);
  const res = await saveContent(ctxOf(c), r.owner, file, c.req.raw, actorOf(r));
  return json(c, { file: fileDto(res.row), unchanged: res.unchanged }, 200, res.rev);
});

publicRoutes.put('/:token/files/:id/bundle', async (c) => {
  const r = await resolve(c.var.db, c.req.param('token'));
  const file = await scopedFile(c.var.db, r, parseWith(FileIdSchema, c.req.param('id')));
  needEdit(r);
  assertHtmlFile(file);
  const res = await commitBundle(
    ctxOf(c),
    r.owner,
    file,
    parseWith(BundleManifestSchema, await readJson(c)),
    actorOf(r),
  );
  return json(c, res.body, 200, res.rev);
});

publicRoutes.post('/:token/files/:id/raw-url', async (c) => {
  const r = await resolve(c.var.db, c.req.param('token'));
  const file = await scopedFile(c.var.db, r, parseWith(FileIdSchema, c.req.param('id')));
  return json(c, await rawUrlFor(c.env, file));
});

async function folderInScope(db: Db, r: Resolved, id: string): Promise<FolderRow> {
  const f = await db
    .select()
    .from(folders)
    .where(and(eq(folders.id, id), isNull(folders.deletedAt)))
    .get();
  if (!f || f.ownerId !== r.owner || !(await isInSubtree(db, r.folder!.id, f.id))) throw notFound();
  return f;
}

publicRoutes.post('/:token/files', async (c) => {
  const db = c.var.db;
  const r = await resolve(db, c.req.param('token'));
  const q = queryOf(c, CreateFileQuerySchema);
  needFolderShare(r);
  await folderInScope(db, r, q.folder_id);
  needEdit(r);
  const { row, rev } = await createFile(ctxOf(c), r.owner, {
    id: q.id,
    folderId: q.folder_id,
    name: q.name,
    kind: q.kind,
    req: c.req.raw,
    actor: actorOf(r),
  });
  return json(c, fileDto(row), 201, rev);
});

publicRoutes.post('/:token/folders', async (c) => {
  const db = c.var.db;
  const r = await resolve(db, c.req.param('token'));
  const body = await jsonBody(c, CreateFolderBodySchema);
  needFolderShare(r);
  await folderInScope(db, r, body.parent_id);
  needEdit(r);
  const { row, rev } = await createFolder(ctxOf(c), r.owner, body);
  return json(c, folderDto(row), 201, rev);
});

publicRoutes.delete('/:token/files/:id', async (c) => {
  const db = c.var.db;
  const r = await resolve(db, c.req.param('token'));
  const file = await scopedFile(db, r, parseWith(FileIdSchema, c.req.param('id')));
  needFolderShare(r);
  needEdit(r);
  return noContent(await trashFile(ctxOf(c), r.owner, file));
});

publicRoutes.delete('/:token/folders/:id', async (c) => {
  const db = c.var.db;
  const r = await resolve(db, c.req.param('token'));
  const folder = await folderInScope(db, r, parseWith(FolderIdSchema, c.req.param('id')));
  needFolderShare(r);
  needEdit(r);
  if (folder.id === r.folder!.id)
    throw err('forbidden', 'The shared folder itself cannot be deleted');
  return noContent(await trashFolder(ctxOf(c), r.owner, folder));
});
