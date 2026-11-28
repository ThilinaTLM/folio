import { FolioError, type ErrorCode } from '@folio/shared';
import type { Context } from 'hono';
import type { ZodType } from 'zod';
import { TREE_REV_HEADER } from '@folio/shared';
import type { AppEnv } from '../env.ts';

export type Ctx = Context<AppEnv>;

export const err = (code: ErrorCode, message: string, details?: Record<string, unknown>) =>
  new FolioError(code, message, details);
export const notFound = (what = 'Not found') => err('not_found', what);

function issueError(issues: { path: PropertyKey[]; message: string }[]): FolioError {
  const nameIssue = issues.find((i) => i.path.at(-1) === 'name');
  const first = issues[0];
  const msg = first
    ? `${first.path.length ? first.path.join('.') + ': ' : ''}${first.message}`
    : 'Invalid request';
  return err(nameIssue ? 'invalid_name' : 'bad_request', nameIssue ? nameIssue.message : msg, {
    issues: issues.map((i) => ({ path: i.path.map(String), message: i.message })),
  });
}

export function parseWith<T>(schema: ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) throw issueError(r.error.issues);
  return r.data;
}

export async function jsonBody<T>(c: Ctx | Context, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw err('bad_request', 'Expected a JSON body');
  }
  return parseWith(schema, raw);
}

export function queryOf<T>(c: Ctx | Context, schema: ZodType<T>): T {
  return parseWith(schema, c.req.query());
}

/** Respond with JSON and (optionally) the new tree revision. */
export function json(c: Ctx | Context, body: unknown, status = 200, rev?: number): Response {
  const headers: Record<string, string> = {};
  if (rev !== undefined) headers[TREE_REV_HEADER] = String(rev);
  return c.json(body as never, status as never, headers);
}

export function noContent(rev?: number): Response {
  const headers = new Headers();
  if (rev !== undefined) headers.set(TREE_REV_HEADER, String(rev));
  return new Response(null, { status: 204, headers });
}

/**
 * Read a request body into memory, enforcing `limit` twice: on `Content-Length` before reading, and on the bytes
 * actually received (a missing or false Content-Length cannot get past it). Over the limit: 413 with `details {limit, size}`.
 */
export async function readLimited(
  req: Request,
  limit: number,
  code: 'file_too_large' | 'bundle_too_large' = 'file_too_large',
): Promise<Uint8Array> {
  const label = code === 'file_too_large' ? 'File' : 'Bundle';
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) {
    throw err(code, `${label} is too large (limit ${limit} bytes)`, { limit, size: declared });
  }
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => {});
      throw err(code, `${label} is too large (limit ${limit} bytes)`, { limit, size: total });
    }
    chunks.push(value);
  }
  if (chunks.length === 1) return chunks[0]!;
  const out = new Uint8Array(total);
  let o = 0;
  for (const ch of chunks) {
    out.set(ch, o);
    o += ch.byteLength;
  }
  return out;
}
