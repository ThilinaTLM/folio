import { limitsFromEnv, type MeResponse } from '@folio/shared';
import { eq } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { users, type UserRow } from '../db/schema.ts';
import type { AppEnv, Bindings } from '../env.ts';
import { authenticateToken, authTokenInfo, bearerOf } from './apitoken.ts';
import { err, type Ctx } from './http.ts';
import { b64urlDecode, b64urlEncode, hmac, passwordFingerprint, safeEqual } from './util.ts';

export const SESSION_COOKIE = 'folio_session';
const SESSION_DAYS = 30;
const enc = new TextEncoder();
const dec = new TextDecoder();

interface SessionPayload {
  u: string;
  /** expiry, epoch seconds */
  e: number;
  /** password fingerprint */
  p: string;
}

export async function signSession(env: Bindings, user: UserRow): Promise<string> {
  const payload: SessionPayload = {
    u: user.id,
    e: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400,
    p: passwordFingerprint(user.passwordHash),
  };
  const body = b64urlEncode(enc.encode(JSON.stringify(payload)));
  return `${body}.${await hmac(env.SESSION_SECRET, `session.${body}`)}`;
}

async function readSession(
  env: Bindings,
  value: string | undefined,
): Promise<SessionPayload | null> {
  if (!value) return null;
  const [body, sig] = value.split('.');
  if (!body || !sig) return null;
  if (!safeEqual(await hmac(env.SESSION_SECRET, `session.${body}`), sig)) return null;
  try {
    const p = JSON.parse(dec.decode(b64urlDecode(body))) as SessionPayload;
    return p.e > Date.now() / 1000 ? p : null;
  } catch {
    return null;
  }
}

export async function setSession(c: Ctx, user: UserRow): Promise<void> {
  setCookie(c, SESSION_COOKIE, await signSession(c.env, user), {
    httpOnly: true,
    sameSite: 'Lax',
    secure: c.env.APP_ORIGIN.startsWith('https://'),
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  });
}

export function clearSession(c: Ctx): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: c.env.APP_ORIGIN.startsWith('https://') });
}

/**
 * Loads `c.var.user` from an `Authorization: Bearer folt_…` API token (then also `c.var.apiToken`) or the session
 * cookie, or fails with 401. A bearer header wins over a cookie; browsers never add one on their own.
 */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const bearer = bearerOf(c.req.header('authorization'));
  if (bearer) {
    const { user, row } = await authenticateToken(c, bearer);
    c.set('user', user);
    c.set('apiToken', row);
    return next();
  }
  const session = await readSession(c.env, getCookie(c, SESSION_COOKIE));
  if (!session) throw err('unauthorized', 'Sign in required');
  const user = await c.var.db.select().from(users).where(eq(users.id, session.u)).get();
  if (!user || passwordFingerprint(user.passwordHash) !== session.p)
    throw err('unauthorized', 'Sign in required');
  c.set('user', user);
  await next();
});

export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  if (c.var.user.role !== 'admin') throw err('forbidden', 'Admin only');
  await next();
});

export function userDto(u: UserRow) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    root_folder_id: u.rootFolderId,
    created_at: u.createdAt,
  };
}

export function meResponse(c: Ctx, u: UserRow): MeResponse {
  const res: MeResponse = { user: userDto(u) as MeResponse['user'], limits: limitsFromEnv(c.env) };
  if (c.var.apiToken) res.token = authTokenInfo(c.var.apiToken);
  return res;
}
