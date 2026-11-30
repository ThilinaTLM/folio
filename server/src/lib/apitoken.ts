/**
 * Personal API tokens (`Authorization: Bearer folt_…`) for the CLI (docs/architecture/security.md).
 * Only the SHA-256 is stored. A token acts as its user on an allowlist of routes; a `read` token is GET/HEAD only.
 */
import { API_TOKEN_PREFIX, type AuthTokenInfo } from '@folio/shared';
import { eq } from 'drizzle-orm';
import { apiTokens, users, type ApiTokenRow, type UserRow } from '../db/schema.ts';
import { err, type Ctx } from './http.ts';
import { rateLimit } from './ratelimit.ts';
import { b64urlEncode, nowIso, randomBytes, sha256Hex } from './util.ts';

/** Route prefixes an API token may use. Everything else (admin, tokens, profile, password, logout) is refused. */
const TOKEN_PREFIXES = ['/api/tree', '/api/folders', '/api/files', '/api/trash', '/api/shares'];
const SAFE_METHODS = new Set(['GET', 'HEAD']);
/** `last_used_at` is written at most this often, so normal use costs no extra D1 write per request. */
const LAST_USED_STEP_MS = 3600_000;

export function newApiToken(): { token: string; prefix: string } {
  const token = `${API_TOKEN_PREFIX}${b64urlEncode(randomBytes(32))}`;
  return { token, prefix: token.slice(0, API_TOKEN_PREFIX.length + 4) };
}

/** The bearer credential, if the request carries one. */
export function bearerOf(header: string | undefined): string | null {
  const m = header?.match(/^Bearer\s+(\S+)\s*$/i);
  return m ? m[1]! : null;
}

export function tokenAllowed(path: string, method: string): boolean {
  if (path === '/api/me' || path === '/api/me/') return SAFE_METHODS.has(method);
  return TOKEN_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));
}

export const tokenActive = (r: ApiTokenRow, now = nowIso()) =>
  !r.revokedAt && (!r.expiresAt || r.expiresAt > now);

/** Authenticates a bearer token or throws. Failed attempts count against the per-IP rate limit. */
export async function authenticateToken(
  c: Ctx,
  token: string,
): Promise<{ user: UserRow; row: ApiTokenRow }> {
  const fail = async () => {
    await rateLimit(c.env, `token:${c.req.header('cf-connecting-ip') ?? 'local'}`);
    return err('unauthorized', 'Invalid or expired API token');
  };
  if (!token.startsWith(API_TOKEN_PREFIX)) throw await fail();
  const db = c.var.db;
  const row = await db
    .select()
    .from(apiTokens)
    .where(eq(apiTokens.tokenHash, await sha256Hex(token)))
    .get();
  if (!row || !tokenActive(row)) throw await fail();
  const user = await db.select().from(users).where(eq(users.id, row.userId)).get();
  if (!user) throw await fail();

  if (!tokenAllowed(c.req.path, c.req.method))
    throw err('forbidden', 'API tokens cannot use this endpoint; sign in to the web app');
  if (row.scope === 'read' && !SAFE_METHODS.has(c.req.method))
    throw err('forbidden', 'This API token is read-only');

  const now = Date.now();
  if (!row.lastUsedAt || now - Date.parse(row.lastUsedAt) >= LAST_USED_STEP_MS) {
    const at = new Date(now).toISOString();
    await db.update(apiTokens).set({ lastUsedAt: at }).where(eq(apiTokens.id, row.id));
    row.lastUsedAt = at;
  }
  return { user, row };
}

export const authTokenInfo = (r: ApiTokenRow): AuthTokenInfo => ({
  id: r.id as AuthTokenInfo['id'],
  name: r.name,
  scope: r.scope,
  expires_at: r.expiresAt,
});
