import type { TreeResponse } from '@folio/shared';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { files, folders, shares, users } from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import { fileDto, folderDto, shareMarker } from '../lib/dto.ts';
import { requireUser } from '../lib/session.ts';
import { matchesEtag } from '../services/serve.ts';
import { TREE_REV_HEADER } from '@folio/shared';

export const tree = new Hono<AppEnv>();
tree.use('*', requireUser);

tree.get('/', async (c) => {
  const db = c.var.db;
  const owner = c.var.user.id;
  const now = new Date().toISOString();
  // One batch = one consistent read of the revision and the data.
  const [revRows, folderRows, fileRows, shareRows] = await db.batch([
    db.select({ rev: users.treeRev }).from(users).where(eq(users.id, owner)),
    db
      .select()
      .from(folders)
      .where(and(eq(folders.ownerId, owner), isNull(folders.deletedAt))),
    db
      .select()
      .from(files)
      .where(and(eq(files.ownerId, owner), isNull(files.deletedAt))),
    db
      .select()
      .from(shares)
      .where(
        and(
          eq(shares.ownerId, owner),
          isNull(shares.revokedAt),
          or(isNull(shares.expiresAt), gt(shares.expiresAt, now)),
        ),
      ),
  ]);
  const rev = revRows[0]!.rev;
  const headers = {
    ETag: `"${rev}"`,
    'Cache-Control': 'private, no-cache',
    [TREE_REV_HEADER]: String(rev),
  };
  if (matchesEtag(c.req.raw, String(rev))) return new Response(null, { status: 304, headers });
  const live = new Set([...folderRows.map((f) => f.id), ...fileRows.map((f) => f.id)]);
  const body: TreeResponse = {
    rev,
    folders: folderRows.map((f) => folderDto(f, { asRoot: f.id === c.var.user.rootFolderId })),
    files: fileRows.map(fileDto),
    shares: shareRows.filter((s) => live.has(s.targetId)).map(shareMarker),
  };
  return c.json(body, 200, headers);
});
