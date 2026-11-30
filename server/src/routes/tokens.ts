import {
  ApiTokenIdSchema,
  CreateApiTokenBodySchema,
  newId,
  type ApiTokenDto,
  type CreateApiTokenResponse,
  type ListApiTokensResponse,
} from '@folio/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { apiTokens, type ApiTokenRow } from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import { newApiToken } from '../lib/apitoken.ts';
import { err, json, jsonBody, noContent, notFound, parseWith } from '../lib/http.ts';
import { requireUser } from '../lib/session.ts';
import { nowIso, sha256Hex } from '../lib/util.ts';

/** At most this many active tokens per user, so a script bug cannot fill the table. */
const MAX_TOKENS = 50;

export const apiTokenDto = (r: ApiTokenRow): ApiTokenDto => ({
  id: r.id as ApiTokenDto['id'],
  name: r.name,
  scope: r.scope,
  token_prefix: r.tokenPrefix,
  created_at: r.createdAt,
  expires_at: r.expiresAt,
  last_used_at: r.lastUsedAt,
});

/** Token management. API tokens are refused here by `requireUser` (`tokenAllowed`): a token cannot mint tokens. */
export const tokenRoutes = new Hono<AppEnv>();
tokenRoutes.use('*', requireUser);

const activeFor = (userId: string) =>
  and(eq(apiTokens.userId, userId), isNull(apiTokens.revokedAt));

tokenRoutes.get('/', async (c) => {
  const rows = await c.var.db
    .select()
    .from(apiTokens)
    .where(activeFor(c.var.user.id))
    .orderBy(desc(apiTokens.createdAt));
  const body: ListApiTokensResponse = { tokens: rows.map(apiTokenDto) };
  return json(c, body);
});

tokenRoutes.post('/', async (c) => {
  const body = await jsonBody(c, CreateApiTokenBodySchema);
  if (body.expires_at && Date.parse(body.expires_at) <= Date.now())
    throw err('bad_request', 'expires_at must be in the future', { field: 'expires_at' });
  const db = c.var.db;
  const count = (
    await db.select({ id: apiTokens.id }).from(apiTokens).where(activeFor(c.var.user.id))
  ).length;
  if (count >= MAX_TOKENS)
    throw err('bad_request', `At most ${MAX_TOKENS} API tokens; revoke one first`);
  const { token, prefix } = newApiToken();
  const row: ApiTokenRow = {
    id: newId('k'),
    userId: c.var.user.id,
    name: body.name,
    scope: body.scope,
    tokenHash: await sha256Hex(token),
    tokenPrefix: prefix,
    createdAt: nowIso(),
    expiresAt: body.expires_at ?? null,
    lastUsedAt: null,
    revokedAt: null,
  };
  await db.insert(apiTokens).values(row);
  const res: CreateApiTokenResponse = { api_token: apiTokenDto(row), token };
  return json(c, res, 201);
});

tokenRoutes.delete('/:id', async (c) => {
  const id = parseWith(ApiTokenIdSchema, c.req.param('id'));
  const done = await c.var.db
    .update(apiTokens)
    .set({ revokedAt: nowIso() })
    .where(and(eq(apiTokens.id, id), activeFor(c.var.user.id)))
    .returning({ id: apiTokens.id });
  if (!done.length) throw notFound('Token not found');
  return noContent();
});
