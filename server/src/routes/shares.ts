import {
  CreateShareBodySchema,
  ListSharesQuerySchema,
  PatchShareBodySchema,
  SHARE_TOKEN_PREFIX,
  ShareIdSchema,
  newId,
  type CreateShareResponse,
  type ListSharesResponse,
} from '@folio/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { files, folders, shares, type ShareRow } from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import { shareActive, shareDto } from '../lib/dto.ts';
import { err, json, jsonBody, noContent, notFound, parseWith, queryOf } from '../lib/http.ts';
import { requireUser } from '../lib/session.ts';
import { commit } from '../lib/tree.ts';
import { b64urlEncode, nowIso, randomBytes, sha256Hex } from '../lib/util.ts';

function assertFuture(expiresAt: string | null | undefined) {
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
    throw err('bad_request', 'expires_at must be in the future', { field: 'expires_at' });
  }
}

export const shareRoutes = new Hono<AppEnv>();
shareRoutes.use('*', requireUser);

shareRoutes.get('/', async (c) => {
  const q = queryOf(c, ListSharesQuerySchema);
  const owner = c.var.user.id;
  const rows = await c.var.db
    .select()
    .from(shares)
    .where(
      and(
        eq(shares.ownerId, owner),
        isNull(shares.revokedAt),
        q.target ? eq(shares.targetId, q.target) : undefined,
      ),
    )
    .orderBy(desc(shares.createdAt));
  const body: ListSharesResponse = { shares: rows.map(shareDto) };
  return json(c, body);
});

shareRoutes.post('/', async (c) => {
  const body = await jsonBody(c, CreateShareBodySchema);
  assertFuture(body.expires_at);
  const db = c.var.db;
  const owner = c.var.user.id;
  const isFolder = body.target_id.startsWith('d_');
  const target = isFolder
    ? await db
        .select({ id: folders.id })
        .from(folders)
        .where(
          and(
            eq(folders.id, body.target_id),
            eq(folders.ownerId, owner),
            isNull(folders.deletedAt),
          ),
        )
        .get()
    : await db
        .select({ id: files.id })
        .from(files)
        .where(and(eq(files.id, body.target_id), eq(files.ownerId, owner), isNull(files.deletedAt)))
        .get();
  if (!target) throw notFound('Nothing to share there');

  if (body.reuse) {
    const existing = await db
      .select()
      .from(shares)
      .where(
        and(
          eq(shares.targetId, body.target_id),
          eq(shares.permission, body.permission),
          isNull(shares.revokedAt),
        ),
      )
      .orderBy(desc(shares.createdAt));
    const hit = existing.find((s) => shareActive(s));
    if (hit) {
      const res: CreateShareResponse = { share: shareDto(hit), token: null, reused: true };
      return json(c, res, 200);
    }
  }
  const token = `${SHARE_TOKEN_PREFIX}${b64urlEncode(randomBytes(32))}`;
  const row: ShareRow = {
    id: newId('s'),
    tokenHash: await sha256Hex(token),
    tokenPrefix: token.slice(0, SHARE_TOKEN_PREFIX.length + 4),
    targetType: isFolder ? 'folder' : 'file',
    targetId: body.target_id,
    ownerId: owner,
    permission: body.permission,
    label: body.label ?? null,
    expiresAt: body.expires_at ?? null,
    createdBy: owner,
    createdAt: nowIso(),
    revokedAt: null,
  };
  const rev = await commit(db, owner, [db.insert(shares).values(row)]);
  const res: CreateShareResponse = {
    share: shareDto(row),
    token: token as `fols_${string}`,
    reused: false,
  };
  return json(c, res, 201, rev);
});

async function ownShare(c: {
  var: AppEnv['Variables'];
  req: { param(n: string): string };
}): Promise<ShareRow> {
  const id = parseWith(ShareIdSchema, c.req.param('id'));
  const row = await c.var.db
    .select()
    .from(shares)
    .where(and(eq(shares.id, id), eq(shares.ownerId, c.var.user.id), isNull(shares.revokedAt)))
    .get();
  if (!row) throw notFound('Share not found');
  return row;
}

shareRoutes.patch('/:id', async (c) => {
  const share = await ownShare(c);
  const body = await jsonBody(c, PatchShareBodySchema);
  assertFuture(body.expires_at);
  const set: Partial<ShareRow> = {};
  if (body.permission !== undefined) set.permission = body.permission;
  if (body.label !== undefined) set.label = body.label;
  if (body.expires_at !== undefined) set.expiresAt = body.expires_at;
  if (!Object.keys(set).length) return json(c, shareDto(share));
  const rev = await commit(c.var.db, c.var.user.id, [
    c.var.db.update(shares).set(set).where(eq(shares.id, share.id)),
  ]);
  return json(c, shareDto({ ...share, ...set }), 200, rev);
});

shareRoutes.delete('/:id', async (c) => {
  const share = await ownShare(c);
  const rev = await commit(c.var.db, c.var.user.id, [
    c.var.db.update(shares).set({ revokedAt: nowIso() }).where(eq(shares.id, share.id)),
  ]);
  return noContent(rev);
});
