import { describe, expect, it } from 'vitest';
import {
  RAW_URL_STEP_SECONDS,
  RAW_URL_TTL_SECONDS,
  rawExpiry,
  signRaw,
} from '../src/services/rawurl.ts';
import { APP, Client, E, USERCONTENT, newMember, rawFetch, rootOf } from './helpers.ts';

const rawGet = (url: string, init: RequestInit = {}) => rawFetch(url, init);
const swapHost = (url: string, host: string) => url.replace(USERCONTENT, host);

describe('signed raw', () => {
  it('serves HTML sandboxed, without cookies, from the user-content host only', async () => {
    const { client, me } = await newMember();
    const f = await client.file(rootOf(me), 'page.html', '<h1>hi</h1><script>1</script>');
    const r = await client.post(`/api/files/${f.id}/raw-url`);
    expect(r.status).toBe(200);
    expect(r.json.url).toMatch(new RegExp(`^${USERCONTENT}/raw/t/[^/]+/page\\.html$`));
    expect(new Date(r.json.expires_at).getTime()).toBeGreaterThan(Date.now() + 9 * 60_000);
    const res = await rawGet(r.json.url);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('<h1>hi</h1><script>1</script>');
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(res.headers.get('content-security-policy')).toBe(
      'sandbox allow-scripts allow-forms allow-popups allow-modals',
    );
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('set-cookie')).toBeNull();
    // any trailing path serves a single file
    expect((await rawGet(r.json.url.replace('page.html', 'whatever'))).status).toBe(200);
    // never from the app host
    expect((await rawGet(swapHost(r.json.url, APP))).status).toBe(404);
    expect((await rawGet(swapHost(r.json.url, 'https://evil.example'))).status).toBe(404);
    // and the user-content host serves nothing else
    expect((await rawGet(`${USERCONTENT}/api/me`)).status).toBe(404);
    expect((await rawGet(`${USERCONTENT}/`)).status).toBe(404);
  });

  it('generic files are attachments unless inline-safe; SVG never inline', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const url = async (name: string, body: string | Uint8Array) =>
      (await client.post(`/api/files/${(await client.file(root, name, body)).id}/raw-url`)).json
        .url as string;
    const bin = await rawGet(await url('a.bin', 'data'));
    expect(bin.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(bin.headers.get('x-content-type-options')).toBe('nosniff');
    const svg = await rawGet(await url('a.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'));
    expect(svg.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(svg.headers.get('content-security-policy')).toContain('sandbox');
    const png = await rawGet(await url('a.png', new Uint8Array([1, 2, 3])));
    expect(png.headers.get('content-disposition')).toMatch(/^inline/);
    const txt = await rawGet(await url('a.txt', 'hello'));
    expect(txt.headers.get('content-disposition')).toMatch(/^inline/);
    expect((await rawGet(await url('a.md', '# x'))).headers.get('content-disposition')).toMatch(
      /^attachment/,
    );
  });

  it('supports ETag/304 and Range', async () => {
    const { client, me } = await newMember();
    const f = await client.file(rootOf(me), 'r.txt', '0123456789');
    const { url } = (await client.post(`/api/files/${f.id}/raw-url`)).json;
    const first = await rawGet(url);
    expect(
      (await rawGet(url, { headers: { 'if-none-match': first.headers.get('etag')! } })).status,
    ).toBe(304);
    const part = await rawGet(url, { headers: { range: 'bytes=2-4' } });
    expect(part.status).toBe(206);
    expect(await part.text()).toBe('234');
    expect(part.headers.get('content-range')).toBe('bytes 2-4/10');
  });

  it('expiries are rounded up to a step: TTL to TTL + step from now', () => {
    const now = Date.UTC(2026, 0, 1, 0, 0, 1); // just past a step boundary
    const exp = rawExpiry(now);
    expect(exp % RAW_URL_STEP_SECONDS).toBe(0);
    const life = exp - Math.floor(now / 1000);
    expect(life).toBeGreaterThanOrEqual(RAW_URL_TTL_SECONDS);
    expect(life).toBeLessThan(RAW_URL_TTL_SECONDS + RAW_URL_STEP_SECONDS);
    expect(rawExpiry(now + 60_000)).toBe(exp); // the same URL for a while
  });

  it('mints the same URL for the same content, cacheable by the browser until it expires', async () => {
    const { client, me } = await newMember();
    const f = await client.file(rootOf(me), 'c.png', new Uint8Array([1, 2, 3]));
    const a = (await client.post(`/api/files/${f.id}/raw-url`)).json;
    const b = (await client.post(`/api/files/${f.id}/raw-url`)).json;
    // two mints a moment apart share the step (a step boundary in between is the rare exception)
    if (a.expires_at === b.expires_at) expect(b.url).toBe(a.url);
    const res = await rawGet(a.url);
    const cc = res.headers.get('cache-control')!;
    const maxAge = Number(/max-age=(\d+)/.exec(cc)![1]);
    expect(cc).toMatch(/^private, max-age=\d+, immutable$/);
    const left = (new Date(a.expires_at).getTime() - Date.now()) / 1000;
    expect(maxAge).toBeLessThanOrEqual(Math.ceil(left));
    expect(maxAge).toBeGreaterThan(left - 5);
    // a new content hash is a new URL
    await client.put(`/api/files/${f.id}/content`, new Uint8Array([4]));
    expect((await client.post(`/api/files/${f.id}/raw-url`)).json.url).not.toBe(a.url);
  });

  it('rejects expired, tampered, forged and stale signatures', async () => {
    const { client, me } = await newMember();
    const f = await client.file(rootOf(me), 'p.html', '<p>');
    const { url } = (await client.post(`/api/files/${f.id}/raw-url`)).json;
    const token = url.split('/raw/t/')[1].split('/')[0] as string;
    const [id, hash, exp, sig] = token.split('.') as [string, string, string, string];
    const at = (t: string) => `${USERCONTENT}/raw/t/${t}/p.html`;
    expect((await rawGet(at(token))).status).toBe(200);
    // expired but correctly signed
    const past = Math.floor(Date.now() / 1000) - 5;
    expect((await rawGet(at(await signRaw(E, id, hash, past)))).status).toBe(404);
    // tampered: another expiry, another file, another hash, a flipped signature
    expect((await rawGet(at(`${id}.${hash}.${Number(exp) + 3600}.${sig}`))).status).toBe(404);
    const other = await client.file(rootOf(me), 'o.html', '<o>');
    expect((await rawGet(at(`${other.id}.${hash}.${exp}.${sig}`))).status).toBe(404);
    expect((await rawGet(at(`${id}.${'0'.repeat(64)}.${exp}.${sig}`))).status).toBe(404);
    expect((await rawGet(at(`${id}.${hash}.${exp}.${sig.slice(0, -2)}AA`))).status).toBe(404);
    expect((await rawGet(at('garbage'))).status).toBe(404);
    expect(
      (await rawGet(at(await signRaw({ ...E, RAW_URL_SECRET: 'other' }, id, hash, Number(exp)))))
        .status,
    ).toBe(404);
    // content changed since signing: the link dies
    await client.put(`/api/files/${f.id}/content`, '<p>v2');
    expect((await rawGet(at(token))).status).toBe(404);
    // trashed: dead too
    const { url: u2 } = (await client.post(`/api/files/${f.id}/raw-url`)).json;
    expect((await rawGet(u2)).status).toBe(200);
    await client.del(`/api/files/${f.id}`);
    expect((await rawGet(u2)).status).toBe(404);
  });

  it('public raw-url works for guests within scope only', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const d = await client.folder(root, 'd');
    const inside = await client.file(d.id, 'in.html', '<in>');
    const outside = await client.file(root, 'out.html', '<out>');
    const s = (await client.post('/api/shares', { target_id: d.id })).json;
    const guest = new Client(false);
    const ok = await guest.post(`/api/public/${s.token}/files/${inside.id}/raw-url`);
    expect(ok.status).toBe(200);
    expect(await (await rawGet(ok.json.url)).text()).toBe('<in>');
    expect((await guest.post(`/api/public/${s.token}/files/${outside.id}/raw-url`)).status).toBe(
      404,
    );
  });
});
