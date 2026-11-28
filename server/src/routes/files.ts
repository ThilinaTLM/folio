import {
  BUNDLE_CONTENT_TYPE,
  CopyFileBodySchema,
  CreateFileQuerySchema,
  DeleteFileQuerySchema,
  FileIdSchema,
  PatchFileBodySchema,
  defaultContentType,
  kindOf,
  type ContentSaveResponse,
} from '@folio/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { files, shares } from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import { fileDto } from '../lib/dto.ts';
import { err, json, jsonBody, noContent, notFound, parseWith, queryOf } from '../lib/http.ts';
import { requireUser } from '../lib/session.ts';
import { assertNameFree, commit, liveFolder } from '../lib/tree.ts';
import { nowIso } from '../lib/util.ts';
import { deletePrefix } from '../services/blobs.ts';
import {
  copyFile,
  createFile,
  liveFile,
  saveContent,
  trashFile,
  type Ctx,
} from '../services/files.ts';
import { contentKey } from '../services/blobs.ts';
import { dispositionFor, serveBlob } from '../services/serve.ts';
import { rawUrlFor } from '../services/rawurl.ts';
import { bundleRoutes } from './bundles.ts';

export const fileRoutes = new Hono<AppEnv>();
fileRoutes.use('*', requireUser);

const ctxOf = (c: { env: AppEnv['Bindings']; var: AppEnv['Variables'] }): Ctx => ({
  env: c.env,
  db: c.var.db,
  limits: c.var.limits,
});
const actorOf = (c: { var: AppEnv['Variables'] }) => ({ userId: c.var.user.id, shareId: null });

/** Serve a file's content from the app origin: never rendered (attachment unless inline-safe). */
export function contentResponse(
  c: { env: AppEnv['Bindings']; req: { raw: Request } },
  file: typeof files.$inferSelect,
) {
  const disposition = dispositionFor(file.contentType);
  return serveBlob(c.env.BUCKET, c.req.raw, {
    key: contentKey(file.id, file.hash),
    contentType: file.contentType,
    etag: file.hash,
    filename: file.name,
    disposition,
    headers:
      disposition === 'attachment'
        ? { 'Content-Security-Policy': "default-src 'none'; sandbox" }
        : undefined,
  });
}

fileRoutes.post('/', async (c) => {
  const q = queryOf(c, CreateFileQuerySchema);
  const { row, rev } = await createFile(ctxOf(c), c.var.user.id, {
    id: q.id,
    folderId: q.folder_id,
    name: q.name,
    kind: q.kind,
    req: c.req.raw,
    actor: actorOf(c),
  });
  return json(c, fileDto(row), 201, rev);
});

fileRoutes.get('/:id', async (c) => {
  const id = parseWith(FileIdSchema, c.req.param('id'));
  return json(c, fileDto(await liveFile(c.var.db, c.var.user.id, id)));
});

fileRoutes.get('/:id/content', async (c) => {
  const id = parseWith(FileIdSchema, c.req.param('id'));
  return contentResponse(c, await liveFile(c.var.db, c.var.user.id, id));
});

fileRoutes.put('/:id/content', async (c) => {
  const id = parseWith(FileIdSchema, c.req.param('id'));
  const file = await liveFile(c.var.db, c.var.user.id, id);
  const res = await saveContent(ctxOf(c), c.var.user.id, file, c.req.raw, actorOf(c));
  const body: ContentSaveResponse = { file: fileDto(res.row), unchanged: res.unchanged };
  return json(c, body, 200, res.rev);
});

fileRoutes.patch('/:id', async (c) => {
  const id = parseWith(FileIdSchema, c.req.param('id'));
  const body = await jsonBody(c, PatchFileBodySchema);
  const db = c.var.db;
  const owner = c.var.user.id;
  const file = await liveFile(db, owner, id);
  const set: Partial<typeof files.$inferInsert> = {};
  const folderId = body.folder_id ?? file.folderId;
  const name = body.name ?? file.name;
  if (body.name !== undefined && body.name !== file.name) {
    const k = kindOf(body.name);
    const forcedGeneric = file.kind === 'file' && kindOf(file.name) !== 'file';
    if (k !== file.kind && !forcedGeneric)
      throw err('kind_mismatch', `Renaming to "${body.name}" would change the kind (${file.kind})`);
    set.name = body.name;
    if (file.contentType !== BUNDLE_CONTENT_TYPE && file.kind === 'file')
      set.contentType = defaultContentType('file', body.name);
  }
  if (body.folder_id !== undefined && body.folder_id !== file.folderId) {
    await liveFolder(db, owner, body.folder_id);
    set.folderId = body.folder_id;
  }
  if (set.name !== undefined || set.folderId !== undefined)
    await assertNameFree(db, folderId, name, file.id);
  if (body.description !== undefined) set.description = body.description;
  if (body.pinned !== undefined) set.pinnedAt = body.pinned ? (file.pinnedAt ?? nowIso()) : null;
  if (!Object.keys(set).length) return json(c, fileDto(file));
  set.updatedAt = nowIso();
  const rev = await commit(db, owner, [
    db
      .update(files)
      .set(set)
      .where(and(eq(files.id, id), isNull(files.deletedAt))),
  ]);
  return json(c, fileDto({ ...file, ...set } as typeof file), 200, rev);
});

fileRoutes.post('/:id/copy', async (c) => {
  const id = parseWith(FileIdSchema, c.req.param('id'));
  const body = await jsonBody(c, CopyFileBodySchema);
  const src = await liveFile(c.var.db, c.var.user.id, id);
  const { row, rev } = await copyFile(
    ctxOf(c),
    c.var.user.id,
    src,
    { id: body.id, folderId: body.folder_id ?? src.folderId, name: body.name },
    actorOf(c),
  );
  return json(c, fileDto(row), 201, rev);
});

fileRoutes.delete('/:id', async (c) => {
  const id = parseWith(FileIdSchema, c.req.param('id'));
  const q = queryOf(c, DeleteFileQuerySchema);
  const db = c.var.db;
  const owner = c.var.user.id;
  if (q.permanent === '1') {
    const file = await db
      .select()
      .from(files)
      .where(and(eq(files.id, id), eq(files.ownerId, owner)))
      .get();
    if (!file) throw notFound('File not found');
    const rev = await commit(db, owner, [
      db.delete(shares).where(eq(shares.targetId, id)),
      db.delete(files).where(eq(files.id, id)),
    ]);
    await deletePrefix(c.env, `files/${id}/`).catch(() => {});
    return noContent(rev);
  }
  const file = await liveFile(db, owner, id);
  return noContent(await trashFile(ctxOf(c), owner, file));
});

fileRoutes.post('/:id/raw-url', async (c) => {
  const id = parseWith(FileIdSchema, c.req.param('id'));
  const file = await liveFile(c.var.db, c.var.user.id, id);
  return json(c, await rawUrlFor(c.env, file));
});

fileRoutes.route('/', bundleRoutes);
