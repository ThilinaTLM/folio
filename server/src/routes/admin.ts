import {
  CreateInviteBodySchema,
  InviteIdSchema,
  PatchUserBodySchema,
  type AdminUserDto,
  UserIdSchema,
  newId,
  type AdminUsersResponse,
  type CreateInviteResponse,
} from '@folio/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { apiTokens, files, folders, invites, shares, users } from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import { err, json, jsonBody, noContent, notFound, parseWith } from '../lib/http.ts';
import { requireAdmin, requireUser, userDto } from '../lib/session.ts';
import { b64urlEncode, nowIso, randomBytes, sha256Hex } from '../lib/util.ts';

export const admin = new Hono<AppEnv>();
admin.use('*', requireUser, requireAdmin);

const inviteDto = (r: typeof invites.$inferSelect) => ({
  id: r.id,
  email: r.email,
  note: r.note,
  created_by: r.createdBy,
  expires_at: r.expiresAt,
  accepted_at: r.acceptedAt,
});

admin.get('/users', async (c) => {
  const db = c.var.db;
  const rows = await db.select().from(users).orderBy(users.createdAt).all();
  const usage = await db.all<{ owner_id: string; used: number; n: number }>(
    sql`SELECT owner_id, COALESCE(SUM(size), 0) AS used, COUNT(*) AS n FROM files WHERE deleted_at IS NULL GROUP BY owner_id`,
  );
  const byOwner = new Map(usage.map((u) => [u.owner_id, u]));
  const pending = await db
    .select()
    .from(invites)
    .where(isNull(invites.acceptedAt))
    .orderBy(invites.createdAt)
    .all();
  const body = {
    users: rows.map((u) => ({
      ...userDto(u),
      used_bytes: byOwner.get(u.id)?.used ?? 0,
      file_count: byOwner.get(u.id)?.n ?? 0,
    })),
    invites: pending.map(inviteDto),
  };
  return json(c, body as unknown as AdminUsersResponse);
});

admin.post('/invites', async (c) => {
  const body = await jsonBody(c, CreateInviteBodySchema);
  const db = c.var.db;
  const email = body.email.trim().toLowerCase();
  if (await db.select({ id: users.id }).from(users).where(eq(users.email, email)).get()) {
    throw err('bad_request', 'A user with that email already exists');
  }
  await db.delete(invites).where(and(eq(invites.email, email), isNull(invites.acceptedAt)));
  const token = `foli_${b64urlEncode(randomBytes(32))}`;
  const now = new Date();
  const row: typeof invites.$inferSelect = {
    id: newId('i'),
    email,
    tokenHash: await sha256Hex(token),
    note: body.note ?? null,
    createdBy: c.var.user.id,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + (body.expires_in_days ?? 7) * 86400_000).toISOString(),
    acceptedAt: null,
  };
  await db.insert(invites).values(row);
  const res = { invite: inviteDto(row), token, accept_url: `${c.env.APP_ORIGIN}/invite/${token}` };
  return json(c, res as unknown as CreateInviteResponse, 201);
});

admin.delete('/invites/:id', async (c) => {
  const id = parseWith(InviteIdSchema, c.req.param('id'));
  const gone = await c.var.db
    .delete(invites)
    .where(and(eq(invites.id, id), isNull(invites.acceptedAt)))
    .returning({ id: invites.id });
  if (!gone.length) throw notFound('Invite not found');
  return noContent();
});

const adminCount = async (db: AppEnv['Variables']['db']) =>
  (await db.get<{ n: number }>(sql`SELECT COUNT(*) AS n FROM users WHERE role = 'admin'`))?.n ?? 0;

admin.patch('/users/:id', async (c) => {
  const id = parseWith(UserIdSchema, c.req.param('id'));
  const body = await jsonBody(c, PatchUserBodySchema);
  const db = c.var.db;
  const target = await db.select().from(users).where(eq(users.id, id)).get();
  if (!target) throw notFound('User not found');
  if (target.role === 'admin' && body.role !== 'admin' && (await adminCount(db)) <= 1) {
    throw err('last_admin', 'There must be at least one admin');
  }
  const [row] = await db.update(users).set({ role: body.role }).where(eq(users.id, id)).returning();
  const usage = await db.get<{ used: number; n: number }>(
    sql`SELECT COALESCE(SUM(size), 0) AS used, COUNT(*) AS n FROM files WHERE owner_id = ${id} AND deleted_at IS NULL`,
  );
  const out = { ...userDto(row!), used_bytes: usage?.used ?? 0, file_count: usage?.n ?? 0 };
  return json(c, out as unknown as AdminUserDto);
});

admin.delete('/users/:id', async (c) => {
  const id = parseWith(UserIdSchema, c.req.param('id'));
  if (id === c.var.user.id) throw err('bad_request', 'You cannot delete your own account');
  const db = c.var.db;
  const target = await db.select().from(users).where(eq(users.id, id)).get();
  if (!target) throw notFound('User not found');
  if (target.role === 'admin' && (await adminCount(db)) <= 1) {
    throw err('last_admin', 'There must be at least one admin');
  }
  // Rows go now; blobs are removed by the daily orphan cleanup.
  await db.batch([
    db.delete(shares).where(eq(shares.ownerId, id)),
    db.delete(files).where(eq(files.ownerId, id)),
    db.delete(folders).where(eq(folders.ownerId, id)),
    db.delete(invites).where(eq(invites.createdBy, id)),
    db.delete(apiTokens).where(eq(apiTokens.userId, id)),
    db.delete(users).where(eq(users.id, id)),
  ]);
  return noContent();
});
