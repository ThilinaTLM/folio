import {
  AcceptInviteBodySchema,
  ChangePasswordBodySchema,
  LoginBodySchema,
  PatchMeBodySchema,
  type InviteInfo,
  errorEnvelope,
  newId,
} from '@folio/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { apiTokens, folders, invites, users, type UserRow } from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import type { Db } from '../lib/db.ts';
import { err, jsonBody, json, type Ctx } from '../lib/http.ts';
import { rateLimit } from '../lib/ratelimit.ts';
import { clearSession, meResponse, requireUser, setSession } from '../lib/session.ts';
import {
  fakeVerify,
  hashPassword,
  nowIso,
  safeEqual,
  sha256Hex,
  verifyPassword,
} from '../lib/util.ts';

export async function createUser(
  db: Db,
  p: { email: string; name: string; password: string; role: 'admin' | 'member' },
): Promise<UserRow> {
  const now = nowIso();
  const rootId = newId('d');
  const user: UserRow = {
    id: newId('u'),
    email: p.email,
    name: p.name,
    passwordHash: await hashPassword(p.password),
    role: p.role,
    rootFolderId: rootId,
    treeRev: 0,
    createdAt: now,
  };
  await db.batch([
    db.insert(folders).values({
      id: rootId,
      ownerId: user.id,
      parentId: null,
      name: '',
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(users).values(user),
  ]);
  return user;
}

const clientIp = (c: Ctx) => c.req.header('cf-connecting-ip') ?? 'local';

export const auth = new Hono<AppEnv>();

auth.post('/login', async (c) => {
  await rateLimit(c.env, `login:${clientIp(c)}`);
  const body = await jsonBody(c, LoginBodySchema);
  const email = body.email.trim().toLowerCase();
  const db = c.var.db;
  let user = await db.select().from(users).where(eq(users.email, email)).get();
  if (!user) {
    const count = await db.get<{ n: number }>(sql`SELECT COUNT(*) AS n FROM users`);
    const { BOOTSTRAP_ADMIN_EMAIL: be, BOOTSTRAP_ADMIN_PASSWORD: bp } = c.env;
    if (
      count?.n === 0 &&
      be &&
      bp &&
      safeEqual(email, be.trim().toLowerCase()) &&
      safeEqual(body.password, bp)
    ) {
      user = await createUser(db, { email, name: 'Admin', password: bp, role: 'admin' });
    } else {
      await fakeVerify(body.password);
      throw err('invalid_credentials', 'Wrong email or password');
    }
  } else if (!(await verifyPassword(body.password, user.passwordHash))) {
    throw err('invalid_credentials', 'Wrong email or password');
  }
  await setSession(c, user);
  return json(c, meResponse(c, user));
});

auth.post('/logout', (c) => {
  clearSession(c);
  return c.body(null, 204);
});

auth.get('/invite/:token', async (c) => {
  await rateLimit(c.env, `invite:${clientIp(c)}`);
  const db = c.var.db;
  const invite = await db
    .select()
    .from(invites)
    .where(
      and(eq(invites.tokenHash, await sha256Hex(c.req.param('token'))), isNull(invites.acceptedAt)),
    )
    .get();
  if (!invite || invite.expiresAt < nowIso()) {
    // this endpoint reports a bad invite as 404 (accept-invite keeps the code's default 400)
    return c.json(errorEnvelope('invite_invalid', 'This invite is invalid or has expired'), 404);
  }
  const inviter = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, invite.createdBy))
    .get();
  const body: InviteInfo = {
    email: invite.email,
    note: invite.note,
    invited_by_name: inviter?.name ?? 'An admin',
    expires_at: invite.expiresAt,
  };
  return json(c, body);
});

auth.post('/accept-invite', async (c) => {
  await rateLimit(c.env, `invite:${clientIp(c)}`);
  const body = await jsonBody(c, AcceptInviteBodySchema);
  const db = c.var.db;
  const invalid = () => err('invite_invalid', 'This invite is invalid or has expired');
  const invite = await db
    .select()
    .from(invites)
    .where(and(eq(invites.tokenHash, await sha256Hex(body.token)), isNull(invites.acceptedAt)))
    .get();
  if (!invite || invite.expiresAt < nowIso()) throw invalid();
  if (await db.select({ id: users.id }).from(users).where(eq(users.email, invite.email)).get())
    throw invalid();
  const user = await createUser(db, {
    email: invite.email,
    name: body.name,
    password: body.password,
    role: 'member',
  });
  await db.update(invites).set({ acceptedAt: nowIso() }).where(eq(invites.id, invite.id));
  await setSession(c, user);
  return json(c, meResponse(c, user), 201);
});

export const me = new Hono<AppEnv>();
me.use('*', requireUser);

me.get('/', (c) => json(c, meResponse(c, c.var.user)));

me.patch('/', async (c) => {
  const body = await jsonBody(c, PatchMeBodySchema);
  const [row] = await c.var.db
    .update(users)
    .set({ name: body.name })
    .where(eq(users.id, c.var.user.id))
    .returning();
  return json(c, meResponse(c, row!));
});

me.post('/password', async (c) => {
  await rateLimit(c.env, `password:${c.var.user.id}`);
  const body = await jsonBody(c, ChangePasswordBodySchema);
  const u = c.var.user;
  if (!(await verifyPassword(body.current_password, u.passwordHash)))
    throw err('invalid_credentials', 'The current password is wrong');
  const db = c.var.db;
  // A password change ends other sessions (fingerprint) and revokes every API token, in one batch.
  const [[row]] = await db.batch([
    db
      .update(users)
      .set({ passwordHash: await hashPassword(body.new_password) })
      .where(eq(users.id, u.id))
      .returning(),
    db
      .update(apiTokens)
      .set({ revokedAt: nowIso() })
      .where(and(eq(apiTokens.userId, u.id), isNull(apiTokens.revokedAt))),
  ]);
  await setSession(c, row!); // the old session carried the old password fingerprint
  return c.body(null, 204);
});
