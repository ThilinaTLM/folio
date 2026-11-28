/** Serves the SPA from ASSETS with a per-response CSP nonce, and gives /drawio/* its own CSP. */
import { CSP_NONCE_PLACEHOLDER } from '@folio/shared';
import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';
import { b64urlEncode, randomBytes } from '../lib/util.ts';

export function appCsp(nonce: string, usercontentOrigin: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    `style-src 'self' 'nonce-${nonce}'`,
    `img-src 'self' data: blob: ${usercontentOrigin}`,
    `media-src 'self' blob: ${usercontentOrigin}`,
    `frame-src ${usercontentOrigin} 'self'`,
    "connect-src 'self'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/**
 * The self-hosted draw.io webapp needs inline scripts and eval, so it gets a looser CSP than the app. It is
 * framed by the app (same origin) only, gets no nonce, and shares nothing but the origin with the SPA.
 */
export const DRAWIO_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-ancestors 'self'",
].join('; ');

const wantsHtml = (req: Request) => (req.headers.get('accept') ?? '').includes('text/html');

export async function shell(c: Context<AppEnv>): Promise<Response> {
  const req = c.req.raw;
  if (req.method !== 'GET' && req.method !== 'HEAD')
    return c.json({ error: { code: 'not_found', message: 'Not found' } }, 404);
  const url = new URL(req.url);

  if (url.pathname.startsWith('/drawio/')) {
    const res = await c.env.ASSETS.fetch(req);
    const out = new Response(res.body, res);
    out.headers.set('Content-Security-Policy', DRAWIO_CSP);
    return out;
  }

  let res = await c.env.ASSETS.fetch(req);
  const isNav =
    wantsHtml(req) ||
    url.pathname.startsWith('/s/') ||
    !url.pathname.split('/').pop()!.includes('.');
  if (res.status === 404 && isNav)
    res = await c.env.ASSETS.fetch(
      new Request(new URL('/', url), { method: 'GET', headers: req.headers }),
    );
  if (!(res.headers.get('content-type') ?? '').startsWith('text/html'))
    return new Response(res.body, res);

  const nonce = b64urlEncode(randomBytes(16));
  const html = (await res.text()).replaceAll(CSP_NONCE_PLACEHOLDER, nonce);
  const headers = new Headers(res.headers);
  headers.delete('etag');
  headers.delete('content-length');
  headers.set('Cache-Control', 'no-cache');
  headers.set(
    'Content-Security-Policy',
    appCsp(nonce, c.env.USERCONTENT_ORIGIN.replace(/\/$/, '')),
  );
  return new Response(req.method === 'HEAD' ? null : html, {
    status: res.status === 404 ? 200 : res.status,
    headers,
  });
}
