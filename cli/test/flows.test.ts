import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { run } from '../src/cli.ts';
import { FakeFolio, harness } from './helpers.ts';

const valid = JSON.stringify({ type: 'excalidraw', elements: [] });

describe('API client and auth', () => {
  it('sends bearer + X-Folio-Client and maps errors to exit codes', async () => {
    const f = new FakeFolio();
    const h = harness(f, { FOLIO_TOKEN: 'folt_wrongwrongwrong' });
    expect(await run(['ls'], h.ctx)).toBe(3);
    expect(h.errs.join('')).toContain('unauthorized');
    const h2 = harness(f);
    expect(await run(['cat', '/nope.md'], h2.ctx)).toBe(2);
    expect(f.calls.every((c) => c.headers.get('Authorization')?.startsWith('Bearer '))).toBe(true);
  });
  it('reports a missing login with exit 3', async () => {
    const h = harness(null);
    expect(await run(['ls'], h.ctx)).toBe(3);
  });
  it('login verifies via /api/me and stores config 0600; whoami shows scope', async () => {
    const f = new FakeFolio();
    f.scope = 'read';
    const h = harness(f, { FOLIO_URL: '', FOLIO_TOKEN: '' });
    expect(await run(['login', '--url', f.base, '--token', f.token], h.ctx)).toBe(0);
    const path = join(h.dir, 'config', 'folio', 'config.json');
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({ url: f.base, token: f.token });
    const { statSync } = await import('node:fs');
    if (process.platform !== 'win32') expect(statSync(path).mode & 0o777).toBe(0o600);
    const h2 = harness(f, {
      FOLIO_URL: '',
      FOLIO_TOKEN: '',
      XDG_CONFIG_HOME: join(h.dir, 'config'),
    });
    expect(await run(['whoami'], h2.ctx)).toBe(0);
    expect(h2.out.join('')).toContain('(read)');
    expect(await run(['logout'], h2.ctx)).toBe(0);
  });
  it('read tokens are refused on writes (exit 3)', async () => {
    const f = new FakeFolio();
    f.scope = 'read';
    const h = harness(f);
    writeFileSync(join(h.dir, 'a.md'), 'hi');
    expect(await run(['push', 'a.md'], h.ctx)).toBe(3);
  });
});

describe('push / share flow', () => {
  it('creates, skips unchanged, replaces, validates, and shares with reuse', async () => {
    const f = new FakeFolio();
    const h = harness(f);
    writeFileSync(join(h.dir, 'a.md'), 'hello');
    expect(await run(['push', 'a.md', '/docs/', '--mkdir', '--json'], h.ctx)).toBe(0);
    expect(JSON.parse(h.out.join('')).files[0]).toMatchObject({
      path: '/docs/a.md',
      action: 'created',
    });
    expect([...f.files.values()][0]!.name).toBe('a.md');

    h.out.length = 0;
    expect(await run(['push', 'a.md', '/docs/', '--json'], h.ctx)).toBe(0);
    expect(JSON.parse(h.out.join('')).files[0].action).toBe('unchanged');
    expect(f.calls.filter((c) => c.method === 'PUT').length).toBe(0);

    writeFileSync(join(h.dir, 'a.md'), 'changed');
    h.out.length = 0;
    expect(await run(['push', 'a.md', '/docs/a.md', '--json'], h.ctx)).toBe(0);
    expect(JSON.parse(h.out.join('')).files[0].action).toBe('updated');

    // missing parent without --mkdir
    expect(await run(['push', 'a.md', '/nope/x.md'], harness(f).ctx)).toBe(2);
    // validation
    writeFileSync(join(h.dir, 'bad.excalidraw'), '{"type":"nope"}');
    expect(await run(['push', 'bad.excalidraw', '/'], h.ctx)).toBe(4);
    expect(await run(['push', 'bad.excalidraw', '/', '--no-validate'], h.ctx)).toBe(0);
    // size limit (1000 bytes in the fake)
    writeFileSync(join(h.dir, 'big.md'), 'x'.repeat(2000));
    expect(await run(['push', 'big.md', '/'], h.ctx)).toBe(4);

    // share: creates, then the same call prints the existing link
    h.out.length = 0;
    expect(await run(['share', '/docs/a.md'], h.ctx)).toBe(0);
    const url = `${f.base}/s/${f.shareToken}`;
    expect(h.out.join('').trim()).toBe(url);
    h.out.length = 0;
    expect(await run(['share', '/docs/a.md'], h.ctx)).toBe(0);
    expect(h.out.join('').trim()).toBe(url);
    expect(f.shares).toHaveLength(1);
    // --new creates another
    expect(await run(['share', '/docs/a.md', '--new'], h.ctx)).toBe(0);
    expect(f.shares).toHaveLength(2);
    // unrecoverable link on reuse
    f.hideUrlOnReuse = true;
    const h3 = harness(f);
    expect(await run(['share', '/docs/a.md'], h3.ctx)).toBe(4);
    expect(h3.errs.join('')).toContain('--new');
  });

  it('push --share prints a link; --edit needs --share', async () => {
    const f = new FakeFolio();
    const h = harness(f);
    writeFileSync(join(h.dir, 'a.md'), 'hello');
    expect(await run(['push', 'a.md', '--share'], h.ctx)).toBe(0);
    expect(h.out.join('')).toContain(`${f.base}/s/`);
    expect(await run(['push', 'a.md', '--edit'], h.ctx)).toBe(1);
  });

  it('caches the tree with If-None-Match', async () => {
    const f = new FakeFolio();
    f.addFile(f.root.id, 'x.md', 'x');
    const h = harness(f);
    await run(['ls'], h.ctx);
    await run(['ls'], h.ctx);
    const trees = f.calls.filter((c) => c.path === '/api/tree');
    expect(trees[0]!.headers.get('If-None-Match')).toBeNull();
    expect(trees[1]!.headers.get('If-None-Match')).toBe(`"${f.rev}"`);
  });

  it('sync pushes by hash, skips unchanged and trashes deletions', async () => {
    const f = new FakeFolio();
    const h = harness(f);
    const src = join(h.dir, 'src');
    mkdirSync(join(src, 'sub'), { recursive: true });
    writeFileSync(join(src, 'a.md'), 'a');
    writeFileSync(join(src, 'sub', 'b.md'), 'b');
    expect(await run(['sync', 'src', '/proj', '--json'], h.ctx)).toBe(0);
    expect(JSON.parse(h.out.join('')).counts).toEqual({ created: 2 });
    h.out.length = 0;
    expect(await run(['sync', 'src', '/proj', '--json'], h.ctx)).toBe(0);
    expect(JSON.parse(h.out.join('')).counts).toEqual({ unchanged: 2 });
    writeFileSync(join(src, 'a.md'), 'a2');
    h.out.length = 0;
    await run(['sync', 'src', '/proj', '--json'], h.ctx);
    expect(JSON.parse(h.out.join('')).counts).toEqual({ updated: 1, unchanged: 1 });
    // no --delete: nothing trashed; with --delete the extra remote file goes
    f.addFile([...f.folders.values()].find((d) => d.name === 'proj')!.id, 'extra.md', 'e');
    await run(['sync', 'src', '/proj'], h.ctx);
    expect(f.calls.some((c) => c.method === 'DELETE')).toBe(false);
    h.out.length = 0;
    await run(['sync', 'src', '/proj', '--delete', '--dry-run', '--json'], h.ctx);
    expect(JSON.parse(h.out.join('')).counts.deleted).toBe(1);
    expect(f.calls.some((c) => c.method === 'DELETE')).toBe(false);
    await run(['sync', 'src', '/proj', '--delete'], h.ctx);
    expect(f.calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
  });

  it('pull writes a file; cat writes bytes', async () => {
    const f = new FakeFolio();
    f.addFile(f.root.id, 'x.md', 'content');
    const h = harness(f);
    expect(await run(['pull', '/x.md', 'out.md'], h.ctx)).toBe(0);
    expect(readFileSync(join(h.dir, 'out.md'), 'utf8')).toBe('content');
    expect(await run(['cat', '/x.md'], h.ctx)).toBe(0);
    expect(new TextDecoder().decode(h.bytes[0])).toBe('content');
  });
});

describe('guest mode', () => {
  function setup(permission: 'view' | 'edit') {
    const f = new FakeFolio();
    f.sharePermission = permission;
    const shared = f.addFolder(f.root.id, 'shared');
    f.addFile(f.root.id, 'private.md', 'secret');
    f.addFile(shared.id, 'a.md', 'A');
    f.shareRootId = shared.id;
    const link = `${f.base}/s/${f.shareToken}`;
    // Guests have no account: no FOLIO_TOKEN, and no config.
    const h = harness(f, { FOLIO_URL: '', FOLIO_TOKEN: '' });
    return { f, h, link };
  }

  it('lists and reads relative to the shared item, using only /api/public', async () => {
    const { f, h, link } = setup('view');
    expect(await run(['ls', '--share', link, '--json'], h.ctx)).toBe(0);
    expect(JSON.parse(h.out.join('')).items.map((i: { path: string }) => i.path)).toEqual([
      '/a.md',
    ]);
    expect(await run(['cat', '/a.md', '--share', link], h.ctx)).toBe(0);
    expect(new TextDecoder().decode(h.bytes[0])).toBe('A');
    expect(f.calls.every((c) => c.path.startsWith('/api/public/'))).toBe(true);
    expect(f.calls.every((c) => !c.headers.get('Authorization'))).toBe(true);
    expect(await run(['cat', '/private.md', '--share', link], h.ctx)).toBe(2);
  });

  it('refuses writes on view links, allows them on edit links', async () => {
    const view = setup('view');
    writeFileSync(join(view.h.dir, 'n.md'), 'new');
    expect(await run(['push', 'n.md', '--share', view.link], view.h.ctx)).toBe(3);
    expect(view.h.errs.join('')).toContain('view-only');
    expect(view.f.calls.some((c) => c.method !== 'GET')).toBe(false);

    const edit = setup('edit');
    writeFileSync(join(edit.h.dir, 'n.md'), 'new');
    expect(await run(['push', 'n.md', '--share', edit.link], edit.h.ctx)).toBe(0);
    expect([...edit.f.files.values()].some((x) => x.name === 'n.md')).toBe(true);
  });

  it('never prints the full share token (text, --json, errors)', async () => {
    const { f, h, link } = setup('view');
    await run(['ls', '--share', link], h.ctx);
    await run(['ls', '--share', link, '--json'], h.ctx);
    await run(['cat', '/missing.md', '--share', link], h.ctx);
    await run(['ls', '--share', `${f.base}/s/fols_WRONGWRONGWRONGWRONG`], h.ctx);
    writeFileSync(join(h.dir, 'n.md'), 'new');
    await run(['push', 'n.md', '--share', link], h.ctx);
    const all = h.out.join('') + h.errs.join('');
    expect(all).not.toContain(f.shareToken);
    expect(all).not.toContain('SECRETSECRET');
    expect(all).not.toContain('WRONGWRONG');
  });

  it('never writes the share token to the config', async () => {
    const { h, link } = setup('view');
    await run(['ls', '--share', link], h.ctx);
    const { existsSync } = await import('node:fs');
    expect(existsSync(join(h.dir, 'config', 'folio', 'config.json'))).toBe(false);
  });

  it('pulls a folder file by file', async () => {
    const { h, link } = setup('view');
    expect(await run(['pull', '/', 'out', '--share', link], h.ctx)).toBe(0);
    expect(readFileSync(join(h.dir, 'out', 'a.md'), 'utf8')).toBe('A');
  });

  it('FOLIO_SHARE works like --share', async () => {
    const { f, h, link } = setup('view');
    h.ctx.env.FOLIO_SHARE = link;
    expect(await run(['ls'], h.ctx)).toBe(0);
    expect(f.calls.every((c) => c.path.startsWith('/api/public/'))).toBe(true);
  });
});
