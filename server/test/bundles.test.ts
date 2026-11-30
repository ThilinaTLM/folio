import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { newMember, rawFetch, rootOf, Client } from './helpers.ts';

const sha = async (b: Uint8Array | string) =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest(
        'SHA-256',
        typeof b === 'string' ? strToU8(b) : (b as BufferSource),
      ),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');

async function html(client: Client, root: string, name = 'site.html') {
  const f = await client.file(root, name, '<p>single</p>');
  return f.id;
}
const entry = async (body: string, content_type: string) => ({
  sha256: await sha(body),
  size: strToU8(body).length,
  content_type,
});

describe('HTML bundles', () => {
  it('per-asset flow: missing, put (hash verified, idempotent), commit, serve through the manifest', async () => {
    const { client, me } = await newMember();
    const id = await html(client, rootOf(me));
    const index = '<link rel=stylesheet href="css/app.css"><script src="app.js"></script>';
    const css = 'body{color:red}';
    const manifest = {
      'index.html': await entry(index, 'text/html; charset=utf-8'),
      'css/app.css': await entry(css, 'text/css'),
    };

    const miss = await client.post(`/api/files/${id}/assets/missing`, {
      hashes: [manifest['index.html'].sha256, manifest['css/app.css'].sha256],
    });
    expect(miss.json.missing).toHaveLength(2);
    const early = await client.put(`/api/files/${id}/bundle`, JSON.stringify(manifest), {
      headers: { 'content-type': 'application/json' },
    });
    expect(early.status).toBe(409);
    expect(early.json.error.code).toBe('missing_assets');
    expect(early.json.error.details.missing).toHaveLength(2);

    expect(
      (await client.put(`/api/files/${id}/assets/${manifest['index.html'].sha256}`, 'tampered'))
        .status,
    ).toBe(400);
    expect(
      (await client.put(`/api/files/${id}/assets/${manifest['index.html'].sha256}`, index)).status,
    ).toBe(204);
    expect(
      (await client.put(`/api/files/${id}/assets/${manifest['index.html'].sha256}`, index)).status,
    ).toBe(204); // idempotent
    const partial = await client.put(`/api/files/${id}/bundle`, JSON.stringify(manifest), {
      headers: { 'content-type': 'application/json' },
    });
    expect(partial.json.error.details.missing).toEqual([manifest['css/app.css'].sha256]);
    expect(
      (
        await client.post(`/api/files/${id}/assets/missing`, {
          hashes: [manifest['index.html'].sha256, manifest['css/app.css'].sha256],
        })
      ).json.missing,
    ).toEqual([manifest['css/app.css'].sha256]);
    await client.put(`/api/files/${id}/assets/${manifest['css/app.css'].sha256}`, css);

    const before = (await client.tree()).rev;
    const commit = await client.put(`/api/files/${id}/bundle`, JSON.stringify(manifest), {
      headers: { 'content-type': 'application/json' },
    });
    expect(commit.status).toBe(200);
    expect(commit.json.unchanged).toBe(false);
    expect(commit.json.file.size).toBe(strToU8(index).length + strToU8(css).length);
    expect(commit.json.file.kind).toBe('html');
    expect(Number(commit.headers.get('folio-tree-rev'))).toBe(before + 1);
    expect(
      (
        await client.put(`/api/files/${id}/bundle`, JSON.stringify(manifest), {
          headers: { 'content-type': 'application/json' },
        })
      ).json.unchanged,
    ).toBe(true);
    // the content is the manifest
    expect(
      JSON.parse((await client.get(`/api/files/${id}/content`)).text)['css/app.css'].sha256,
    ).toBe(manifest['css/app.css'].sha256);

    const { url } = (await client.post(`/api/files/${id}/raw-url`)).json;
    expect(url.endsWith('/index.html')).toBe(true);
    const base = url.slice(0, -'index.html'.length);
    const page = await rawFetch(url);
    expect(await page.text()).toBe(index);
    expect(page.headers.get('content-security-policy')).toContain('sandbox allow-scripts');
    const sheet = await rawFetch(base + 'css/app.css');
    expect(await sheet.text()).toBe(css);
    expect(sheet.headers.get('content-type')).toBe('text/css');
    expect(await (await rawFetch(base + 'css/app.css')).text()).toBe(css); // manifest from memory
    expect((await rawFetch(base)).status).toBe(200); // directory → index.html
    expect((await rawFetch(base + 'missing.js')).status).toBe(404);
    expect((await rawFetch(base + '../index.html')).status).toBeLessThan(500);
  });

  it('commit validation: index.html, safe paths, MAX_BUNDLE_BYTES, per-asset size', async () => {
    const { client, me } = await newMember();
    const id = await html(client, rootOf(me));
    const h = { 'content-type': 'application/json' };
    const e = await entry('x', 'text/plain');
    expect(
      (await client.put(`/api/files/${id}/bundle`, JSON.stringify({ 'a.html': e }), { headers: h }))
        .status,
    ).toBe(400);
    expect(
      (
        await client.put(
          `/api/files/${id}/bundle`,
          JSON.stringify({ 'index.html': e, '../x': e }),
          { headers: h },
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await client.put(
          `/api/files/${id}/bundle`,
          JSON.stringify({ 'index.html': e, '/abs': e }),
          { headers: h },
        )
      ).status,
    ).toBe(400);
    const sizes = { limit: 300_000 };
    const mk = (n: number, size: number) =>
      Object.fromEntries(
        Array.from({ length: n }, (_, i) => [i === 0 ? 'index.html' : `f${i}`, { ...e, size }]),
      );
    const big = await client.put(`/api/files/${id}/bundle`, JSON.stringify(mk(4, 90_000)), {
      headers: h,
    });
    expect(big.status).toBe(413);
    expect(big.json.error).toMatchObject({
      code: 'bundle_too_large',
      details: { ...sizes, size: 360_000 },
    });
    const huge = await client.put(`/api/files/${id}/bundle`, JSON.stringify(mk(1, 100_001)), {
      headers: h,
    });
    expect(huge.json.error.code).toBe('file_too_large');
    // an asset over MAX_FILE_BYTES
    const body = new Uint8Array(100_001);
    const r = await client.put(`/api/files/${id}/assets/${await sha(body)}`, body);
    expect(r.status).toBe(413);
    expect(r.json.error.details).toEqual({ limit: 100_000, size: 100_001 });
    // only html files, only json/zip
    const md = await client.file(rootOf(me), 'n.md', 'x');
    expect(
      (
        await client.put(`/api/files/${md.id}/bundle`, JSON.stringify({ 'index.html': e }), {
          headers: h,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await client.put(`/api/files/${id}/bundle`, 'x', {
          headers: { 'content-type': 'text/plain' },
        })
      ).status,
    ).toBe(400);
  });

  it('zip upload: unzips server-side, strips a single top folder, content types', async () => {
    const { client, me } = await newMember();
    const id = await html(client, rootOf(me));
    const zip = zipSync({
      'mysite/index.html': strToU8('<img src=logo.svg>'),
      'mysite/logo.svg': strToU8('<svg/>'),
      'mysite/js/app.js': strToU8('1'),
      '__MACOSX/mysite/._index.html': strToU8('junk'),
    });
    const r = await client.put(`/api/files/${id}/bundle`, zip, {
      headers: { 'content-type': 'application/zip' },
    });
    expect(r.status, r.text).toBe(200);
    const manifest = JSON.parse((await client.get(`/api/files/${id}/content`)).text);
    expect(Object.keys(manifest).sort()).toEqual(['index.html', 'js/app.js', 'logo.svg']);
    expect(manifest['logo.svg'].content_type).toBe('image/svg+xml');
    const { url } = (await client.post(`/api/files/${id}/raw-url`)).json;
    expect(await (await rawFetch(url.replace('index.html', 'js/app.js'))).text()).toBe('1');
    // a zip without an index.html is refused
    const none = await client.put(`/api/files/${id}/bundle`, zipSync({ 'a.txt': strToU8('x') }), {
      headers: { 'content-type': 'application/zip' },
    });
    expect(none.status).toBe(400);
    expect(
      (
        await client.put(`/api/files/${id}/bundle`, 'not a zip', {
          headers: { 'content-type': 'application/zip' },
        })
      ).status,
    ).toBe(400);
  });

  it('zip guards: upload size, per-entry and total uncompressed size, path traversal, lying headers', async () => {
    const { client, me } = await newMember();
    const id = await html(client, rootOf(me));
    const z = { headers: { 'content-type': 'application/zip' } };
    // the zip body itself over MAX_ZIP_UPLOAD_BYTES (200 000)
    const noise = crypto.getRandomValues(new Uint8Array(65_536));
    const fat = zipSync(
      {
        'index.html': strToU8('x'),
        'a.bin': noise,
        'b.bin': noise.slice().reverse(),
        'c.bin': noise.map((x) => x ^ 1),
        'd.bin': noise.map((x) => x ^ 2),
      },
      { level: 0 },
    );
    const tooBig = await client.put(`/api/files/${id}/bundle`, fat, z);
    expect(tooBig.status).toBe(413);
    expect(tooBig.json.error.details.limit).toBe(200_000);
    // a bomb: 150 KB of zeros compresses to ~200 bytes, but one entry may only be 100 000 bytes
    const bomb = zipSync({ 'index.html': strToU8('x'), 'zeros.bin': new Uint8Array(150_000) });
    expect(bomb.length).toBeLessThan(2_000);
    const one = await client.put(`/api/files/${id}/bundle`, bomb, z);
    expect(one.status).toBe(413);
    expect(one.json.error).toMatchObject({
      code: 'file_too_large',
      details: { limit: 100_000, size: 150_000 },
    });
    // many entries, each fine, total over MAX_BUNDLE_BYTES (300 000)
    const many = zipSync({
      'index.html': strToU8('x'),
      ...Object.fromEntries([1, 2, 3, 4].map((i) => [`z${i}.bin`, new Uint8Array(90_000).fill(i)])),
    });
    const total = await client.put(`/api/files/${id}/bundle`, many, z);
    expect(total.status).toBe(413);
    expect(total.json.error.code).toBe('bundle_too_large');
    // traversal
    const evil = await client.put(
      `/api/files/${id}/bundle`,
      zipSync({ 'index.html': strToU8('x'), '../evil.html': strToU8('y') }),
      z,
    );
    expect(evil.status).toBe(400);
    // nothing was committed through any of this
    expect((await client.get(`/api/files/${id}/content`)).text).toBe('<p>single</p>');
    // headers that lie about the uncompressed size: output is capped at the (already checked) declared size
    const lie = zipSync({ 'index.html': new Uint8Array(150_000) });
    const dv = new DataView(lie.buffer, lie.byteOffset, lie.byteLength);
    for (let i = 0; i < lie.length - 4; i++) {
      const sig = dv.getUint32(i, true);
      if (sig === 0x04034b50) dv.setUint32(i + 22, 10, true);
      if (sig === 0x02014b50) dv.setUint32(i + 24, 10, true);
    }
    const liar = await client.put(`/api/files/${id}/bundle`, lie, z);
    expect(liar.status).toBeLessThan(500);
    if (liar.status === 200) expect(liar.json.file.size).toBeLessThanOrEqual(10);
  });

  it('a single-file save over a bundle replaces it; bundles copy with their assets', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const id = await html(client, root);
    const zip = zipSync({ 'index.html': strToU8('<b>'), 'a.js': strToU8('1') });
    await client.put(`/api/files/${id}/bundle`, zip, {
      headers: { 'content-type': 'application/zip' },
    });
    const copy = await client.post(`/api/files/${id}/copy`, {});
    expect(copy.status).toBe(201);
    const { url } = (await client.post(`/api/files/${copy.json.id}/raw-url`)).json;
    expect(await (await rawFetch(url.replace('index.html', 'a.js'))).text()).toBe('1');
    const saved = await client.put(`/api/files/${id}/content`, '<p>plain</p>');
    expect(saved.json.file.content_type).toContain('text/html');
    const { url: u2 } = (await client.post(`/api/files/${id}/raw-url`)).json;
    expect(await (await rawFetch(u2)).text()).toBe('<p>plain</p>');
    // a folder zip expands the bundle
    const z = await client.get(`/api/folders/${root}/zip`);
    const { unzipSync } = await import('fflate');
    expect(Object.keys(unzipSync(z.bytes)).sort()).toEqual(
      ['site.html', 'site copy.html/a.js', 'site copy.html/index.html'].sort(),
    );
  });
});
