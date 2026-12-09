import {
  CopyFolderBodySchema,
  CreateFolderBodySchema,
  FolderIdSchema,
  PatchFolderBodySchema,
  limitsFromEnv,
  type CopyFolderResponse,
} from '@folio/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { folders } from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import { fileDto, folderDto } from '../lib/dto.ts';
import { err, json, jsonBody, noContent, parseWith } from '../lib/http.ts';
import { requireUser } from '../lib/session.ts';
import { assertNameFree, assertNoCycle, commit, liveFolder } from '../lib/tree.ts';
import { nowIso } from '../lib/util.ts';
import {
  assertNotBuiltin,
  copyFolder,
  createFolder,
  ensureQuickShares,
  trashFolder,
  type Ctx,
} from '../services/files.ts';
import { zipFolder } from '../services/zip.ts';

export const folderRoutes = new Hono<AppEnv>();
folderRoutes.use('*', requireUser);

const ctxOf = (c: { env: AppEnv['Bindings']; var: AppEnv['Variables'] }): Ctx => ({
  env: c.env,
  db: c.var.db,
  limits: c.var.limits,
});

folderRoutes.post('/', async (c) => {
  const body = await jsonBody(c, CreateFolderBodySchema);
  const { row, rev } = await createFolder(ctxOf(c), c.var.user.id, body);
  return json(c, folderDto(row), 201, rev);
});

/** The Quick Shares folder, created on first use (`EnsureQuickSharesResponse`). */
folderRoutes.post('/quick-shares', async (c) => {
  const { row, rev } = await ensureQuickShares(ctxOf(c), c.var.user.id, c.var.user.rootFolderId);
  return rev === null ? json(c, folderDto(row)) : json(c, folderDto(row), 201, rev);
});

folderRoutes.patch('/:id', async (c) => {
  const id = parseWith(FolderIdSchema, c.req.param('id'));
  const body = await jsonBody(c, PatchFolderBodySchema);
  const db = c.var.db;
  const owner = c.var.user.id;
  const folder = await liveFolder(db, owner, id);
  const isRoot = !folder.parentId;
  if (isRoot && (body.name !== undefined || body.parent_id !== undefined))
    throw err('bad_request', 'The root folder cannot be renamed or moved');
  if (body.name !== undefined && body.name !== folder.name) assertNotBuiltin(folder, 'renamed');
  if (body.parent_id !== undefined && body.parent_id !== folder.parentId)
    assertNotBuiltin(folder, 'moved');

  const set: Partial<typeof folders.$inferInsert> = {};
  const newParent = body.parent_id ?? folder.parentId!;
  const newName = body.name ?? folder.name;
  if (body.parent_id !== undefined && body.parent_id !== folder.parentId) {
    await liveFolder(db, owner, body.parent_id);
    await assertNoCycle(db, folder.id, body.parent_id);
    set.parentId = body.parent_id;
  }
  if (body.name !== undefined) set.name = body.name;
  if (
    !isRoot &&
    (set.parentId !== undefined || (set.name !== undefined && set.name !== folder.name))
  ) {
    await assertNameFree(db, newParent, newName, folder.id);
  }
  if (body.description !== undefined) set.description = body.description;
  if (body.color !== undefined) set.color = body.color;
  if (body.icon !== undefined) set.icon = body.icon;
  if (body.pinned !== undefined) set.pinnedAt = body.pinned ? (folder.pinnedAt ?? nowIso()) : null;
  if (body.sort !== undefined) set.sort = body.sort ? JSON.stringify(body.sort) : null;
  if (!Object.keys(set).length) return json(c, folderDto(folder, { asRoot: isRoot }));
  set.updatedAt = nowIso();
  const rev = await commit(db, owner, [
    db
      .update(folders)
      .set(set)
      .where(and(eq(folders.id, id), isNull(folders.deletedAt))),
  ]);
  return json(c, folderDto({ ...folder, ...set } as typeof folder, { asRoot: isRoot }), 200, rev);
});

folderRoutes.post('/:id/copy', async (c) => {
  const id = parseWith(FolderIdSchema, c.req.param('id'));
  const body = await jsonBody(c, CopyFolderBodySchema);
  const src = await liveFolder(c.var.db, c.var.user.id, id);
  const res = await copyFolder(ctxOf(c), c.var.user.id, src, body);
  const out: CopyFolderResponse = {
    folders: res.folders.map((f) => folderDto(f)),
    files: res.files.map(fileDto),
  };
  return json(c, out, 201, res.rev);
});

folderRoutes.delete('/:id', async (c) => {
  const id = parseWith(FolderIdSchema, c.req.param('id'));
  const folder = await liveFolder(c.var.db, c.var.user.id, id);
  const rev = await trashFolder(ctxOf(c), c.var.user.id, folder);
  return noContent(rev);
});

folderRoutes.get('/:id/zip', async (c) => {
  const id = parseWith(FolderIdSchema, c.req.param('id'));
  const folder = await liveFolder(c.var.db, c.var.user.id, id);
  const limits = limitsFromEnv(c.env);
  return zipFolder(ctxOf(c), c.var.user.id, folder, limits.max_bundle_bytes);
});
