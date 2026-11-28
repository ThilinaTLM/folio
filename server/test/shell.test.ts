import { describe, expect, it } from 'vitest';
import { APP, rawFetch } from './helpers.ts';

const page = (body: string) => new Response(body, { headers: { 'content-type': 'text/html' } });
const assets = {
  async fetch(req: Request) {
    const p = new URL(req.url).pathname;
    if (p === '/')
      return page(
        '<html><head><meta property="csp-nonce" content="__FOLIO_CSP_NONCE__"><style nonce="__FOLIO_CSP_NONCE__"></style></head><body><script nonce="__FOLIO_CSP_NONCE__">1</script></body></html>',
      );
    if (p === '/drawio/index.html') return page('<script>inline()</script>');
    if (p === '/drawio/js/app.js')
      return new Response('x', { headers: { 'content-type': 'text/javascript' } });
    if (p === '/favicon.svg')
      return new Response('<svg/>', { headers: { 'content-type': 'image/svg+xml' } });
    return new Response('nope', { status: 404 });
  },
} as unknown as Fetcher;
const get = (path: string, headers: Record<string, string> = {}) =>
  rawFetch(APP + path, { headers }, { ASSETS: assets });
const nonceOf = (csp: string) => /script-src 'self' 'nonce-([^']+)'/.exec(csp)![1]!;

describe('app shell and security headers', () => {
  it('injects a fresh nonce for every HTML response and sets the strict CSP', async () => {
    const r = await get('/', { accept: 'text/html' });
    const html = await r.text();
    const csp = r.headers.get('content-security-policy')!;
    const nonce = nonceOf(csp);
    expect(html).not.toContain('__FOLIO_CSP_NONCE__');
    expect(html.split(nonce).length - 1).toBe(3);
    expect(csp).toContain(`style-src 'self' 'nonce-${nonce}'`);
    for (const d of [
      "default-src 'self'",
      "img-src 'self' data: blob: http://127.0.0.1:8787",
      "media-src 'self' blob: http://127.0.0.1:8787",
      "frame-src http://127.0.0.1:8787 'self'",
      "connect-src 'self'",
      "font-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
    ]) {
      expect(csp).toContain(d);
    }
    expect(csp).not.toContain('unsafe-');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(r.headers.get('cache-control')).toBe('no-cache');
    expect(
      nonceOf((await get('/', { accept: 'text/html' })).headers.get('content-security-policy')!),
    ).not.toBe(nonce);
  });

  it('SPA routes and share pages fall back to index.html; share pages send no referrer', async () => {
    const r = await get('/files/projects/acme', { accept: 'text/html' });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('<script nonce=');
    const s = await get('/s/fols_abc/some/path');
    expect(s.status).toBe(200);
    expect(s.headers.get('referrer-policy')).toBe('no-referrer');
    expect(s.headers.get('content-security-policy')).toContain("'nonce-");
    expect((await get('/missing.js')).status).toBe(404);
  });

  it('static assets pass through untouched', async () => {
    const r = await get('/favicon.svg');
    expect(await r.text()).toBe('<svg/>');
    expect(r.headers.get('content-security-policy')).toBeNull();
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('/drawio/* gets its own CSP and no nonce; the app CSP stays strict', async () => {
    for (const p of ['/drawio/index.html', '/drawio/js/app.js']) {
      const r = await get(p, { accept: 'text/html' });
      const csp = r.headers.get('content-security-policy')!;
      expect(csp).toContain("script-src 'self' 'unsafe-inline' 'unsafe-eval'");
      expect(csp).toContain("style-src 'self' 'unsafe-inline'");
      expect(csp).toContain("img-src 'self' data: blob:");
      expect(csp).toContain("connect-src 'self'");
      expect(csp).toContain("frame-ancestors 'self'");
      expect(csp).not.toContain('nonce');
    }
    expect(await (await get('/drawio/index.html')).text()).toBe('<script>inline()</script>');
  });

  it('API responses carry nosniff and unknown API paths are JSON 404s', async () => {
    const r = await get('/api/nope');
    expect(r.status).toBe(404);
    expect(((await r.json()) as any).error.code).toBe('not_found');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    const post = await rawFetch(APP + '/some/page', { method: 'POST' }, { ASSETS: assets });
    expect(post.status).toBe(404);
  });
});
