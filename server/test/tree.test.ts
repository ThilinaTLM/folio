import { newId } from '@folio/shared';
import { describe, expect, it } from 'vitest';
import { newMember, rootOf } from './helpers.ts';

const rev = (r: { headers: Headers }) => Number(r.headers.get('folio-tree-rev'));

describe('tree and folders', () => {
  it('GET /api/tree: ETag = rev, 304 on If-None-Match, private no-cache', async () => {
    const { client, me } = await newMember();
    const t = await client.get('/api/tree');
    expect(t.status).toBe(200);
    expect(t.headers.get('etag')).toBe(`"${t.json.rev}"`);
    expect(t.headers.get('cache-control')).toBe('private, no-cache');
    const root = t.json.folders.find((f: any) => f.id === rootOf(me));
    expect(root.parent_id).toBeNull();
    expect(t.json.shares).toEqual([]);
    const again = await client.get('/api/tree', {
      headers: { 'if-none-match': t.headers.get('etag')! },
    });
    expect(again.status).toBe(304);
    const f = await client.post('/api/folders', { parent_id: rootOf(me), name: 'a' });
    expect(rev(f)).toBe(t.json.rev + 1);
    const stale = await client.get('/api/tree', {
      headers: { 'if-none-match': t.headers.get('etag')! },
    });
    expect(stale.status).toBe(200);
    expect(stale.json.rev).toBe(t.json.rev + 1);
    // the 304 needs nothing but the user row; it still carries the rev
    const same = await client.get('/api/tree', {
      headers: { 'if-none-match': stale.headers.get('etag')! },
    });
    expect(same.status).toBe(304);
    expect(rev(same)).toBe(stale.json.rev);
    expect(same.headers.get('etag')).toBe(`"${stale.json.rev}"`);
    expect(same.headers.get('cache-control')).toBe('private, no-cache');
  });

  it('every tree write bumps the rev by exactly one and returns it', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    let expected = (await client.tree()).rev;
    const step = (r: { status: number; headers: Headers; text: string }) => {
      expect(r.status, r.text).toBeLessThan(300);
      expect(rev(r)).toBe(++expected);
    };
    const a = await client.post('/api/folders', { parent_id: root, name: 'a' });
    step(a);
    const b = await client.post('/api/folders', { parent_id: root, name: 'b' });
    step(b);
    step(await client.patch(`/api/folders/${a.json.id}`, { name: 'a2' }));
    step(await client.patch(`/api/folders/${a.json.id}`, { parent_id: b.json.id }));
    step(
      await client.patch(`/api/folders/${a.json.id}`, {
        description: 'one line',
        color: 'blue',
        icon: '🗂️',
        pinned: true,
        sort: { key: 'name', dir: 'asc' },
      }),
    );
    const f = await client.req('POST', `/api/files?folder_id=${b.json.id}&name=x.md`, {
      body: 'hi',
    });
    step(f);
    step(await client.put(`/api/files/${f.json.id}/content`, 'changed'));
    step(await client.patch(`/api/files/${f.json.id}`, { name: 'y.md' }));
    step(await client.patch(`/api/files/${f.json.id}`, { pinned: true, description: 'd' }));
    step(await client.post(`/api/files/${f.json.id}/copy`, {}));
    step(await client.post(`/api/folders/${b.json.id}/copy`, { parent_id: root }));
    step(await client.del(`/api/files/${f.json.id}`));
    step(await client.del(`/api/folders/${b.json.id}`));
    const share = await client.post('/api/shares', { target_id: a.json.id === 'x' ? '' : root });
    step(share);
    step(await client.patch(`/api/shares/${share.json.share.id}`, { label: 'x' }));
    step(await client.del(`/api/shares/${share.json.share.id}`));
    step(
      await client.post(
        `/api/trash/${(await client.get('/api/trash')).json.entries[0].batch_id}/restore`,
      ),
    );
    expect((await client.tree()).rev).toBe(expected);
    // unchanged content and failed writes do not bump
    const g = await client.file(root, 'g.md', 'same');
    expected++;
    const u = await client.put(`/api/files/${g.id}/content`, 'same');
    expect(u.json.unchanged).toBe(true);
    expect((await client.post('/api/folders', { parent_id: root, name: 'g.md' })).status).toBe(409);
    expect((await client.tree()).rev).toBe(expected);
  });

  it('folder create: client ids (malformed 400, reuse 409 id_conflict), name rules', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const id = newId('d');
    const ok = await client.post('/api/folders', { id, parent_id: root, name: 'mine' });
    expect(ok.status).toBe(201);
    expect(ok.json.id).toBe(id);
    expect(ok.json.parent_id).toBe(root);
    const dup = await client.post('/api/folders', { id, parent_id: root, name: 'other' });
    expect(dup.status).toBe(409);
    expect(dup.json.error.code).toBe('id_conflict');
    expect(
      (await client.post('/api/folders', { id: 'd_nope', parent_id: root, name: 'z' })).status,
    ).toBe(400);
    expect(
      (await client.post('/api/folders', { id: newId('f'), parent_id: root, name: 'z' })).status,
    ).toBe(400);
    const bad = await client.post('/api/folders', { parent_id: root, name: 'a/b' });
    expect(bad.status).toBe(400);
    expect(bad.json.error.code).toBe('invalid_name');
    const clash = await client.post('/api/folders', { parent_id: root, name: 'mine' });
    expect(clash.status).toBe(409);
    expect(clash.json.error.code).toBe('name_conflict');
    expect(
      (await client.post('/api/folders', { parent_id: newId('d'), name: 'orphan' })).status,
    ).toBe(404);
    // case-sensitive
    expect((await client.post('/api/folders', { parent_id: root, name: 'MINE' })).status).toBe(201);
  });

  it('names are unique across files and folders, on create, rename, move and copy', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const d = await client.folder(root, 'docs');
    await client.file(root, 'note.md');
    expect(
      (await client.post('/api/folders', { parent_id: root, name: 'note.md' })).json.error.code,
    ).toBe('name_conflict');
    expect(
      (await client.req('POST', `/api/files?folder_id=${root}&name=docs`, { body: 'x' })).json.error
        .code,
    ).toBe('name_conflict');
    await client.folder(root, 'dir.md');
    const other = await client.file(root, 'other.md');
    expect((await client.patch(`/api/files/${other.id}`, { name: 'dir.md' })).status).toBe(409);
    expect((await client.patch(`/api/files/${other.id}`, { name: 'docs' })).json.error.code).toBe(
      'kind_mismatch',
    );
    expect((await client.patch(`/api/folders/${d.id}`, { name: 'note.md' })).status).toBe(409);
    await client.file(d.id, 'note.md');
    expect(
      (await client.patch(`/api/files/${other.id}`, { folder_id: d.id, name: 'note.md' })).status,
    ).toBe(409);
    const n = (await client.tree()).files.find(
      (f) => f.name === 'note.md' && f.folder_id === root,
    )!;
    expect((await client.patch(`/api/files/${n.id}`, { folder_id: d.id })).status).toBe(409);
    // a copy picks a unique name by itself
    const c1 = await client.post(`/api/files/${n.id}/copy`, {});
    expect(c1.json.name).toBe('note copy.md');
    const c2 = await client.post(`/api/files/${n.id}/copy`, {});
    expect(c2.json.name).toBe('note copy 2.md');
    expect((await client.post(`/api/files/${n.id}/copy`, { name: 'note.md' })).status).toBe(409);
    // a trashed item does not hold its name
    expect((await client.del(`/api/files/${c1.json.id}`)).status).toBe(204);
    expect(
      (await client.post('/api/folders', { parent_id: root, name: 'note copy.md' })).status,
    ).toBe(201);
  });

  it('rename and move; cycle check', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const a = await client.folder(root, 'a');
    const b = await client.folder(a.id, 'b');
    const c = await client.folder(b.id, 'c');
    for (const target of [a.id, b.id, c.id]) {
      const r = await client.patch(`/api/folders/${a.id}`, { parent_id: target });
      expect(r.status).toBe(409);
      expect(r.json.error.code).toBe('cycle');
    }
    const ok = await client.patch(`/api/folders/${c.id}`, { parent_id: root });
    expect(ok.status).toBe(200);
    expect(ok.json.parent_id).toBe(root);
    expect((await client.patch(`/api/folders/${a.id}`, { parent_id: c.id })).status).toBe(200); // legal now
    expect((await client.patch(`/api/folders/${root}`, { name: 'x' })).status).toBe(400);
    const p = await client.patch(`/api/folders/${c.id}`, { pinned: true, description: null });
    expect(p.json.pinned_at).toBeTruthy();
    expect(
      (await client.patch(`/api/folders/${c.id}`, { pinned: false })).json.pinned_at,
    ).toBeNull();
    expect((await client.patch(`/api/folders/${c.id}`, { color: 'chartreuse' })).status).toBe(400);
  });

  it('copy a folder: new ids below the top item, client id for the top, cycle rejected', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const a = await client.folder(root, 'a');
    const sub = await client.folder(a.id, 'sub');
    await client.file(a.id, 'one.md', 'one');
    await client.file(sub.id, 'two.md', 'two');
    const id = newId('d');
    const r = await client.post(`/api/folders/${a.id}/copy`, { id, parent_id: root, name: 'a2' });
    expect(r.status).toBe(201);
    expect(r.json.folders[0].id).toBe(id);
    expect(r.json.folders).toHaveLength(2);
    expect(r.json.files).toHaveLength(2);
    expect(r.json.files.every((f: any) => !['one.md', 'two.md'].includes(f.id))).toBe(true);
    const copied = r.json.files.find((f: any) => f.name === 'two.md');
    expect((await client.get(`/api/files/${copied.id}/content`)).text).toBe('two');
    expect(
      (await client.post(`/api/folders/${a.id}/copy`, { parent_id: sub.id })).json.error.code,
    ).toBe('cycle');
    expect(
      (await client.post(`/api/folders/${a.id}/copy`, { id, parent_id: root })).json.error.code,
    ).toBe('id_conflict');
    expect(
      (await client.post(`/api/folders/${a.id}/copy`, { parent_id: root })).json.folders[0].name,
    ).toBe('a copy');
  });

  it("users cannot see or touch each other's items", async () => {
    const one = await newMember();
    const two = await newMember();
    const f = await one.client.folder(rootOf(one.me), 'private');
    const file = await one.client.file(f.id, 'secret.md');
    expect((await two.client.patch(`/api/folders/${f.id}`, { name: 'x' })).status).toBe(404);
    expect((await two.client.get(`/api/files/${file.id}`)).status).toBe(404);
    expect((await two.client.get(`/api/files/${file.id}/content`)).status).toBe(404);
    expect((await two.client.post('/api/folders', { parent_id: f.id, name: 'in' })).status).toBe(
      404,
    );
    expect((await two.client.tree()).files).toHaveLength(0);
  });

  it('zip download streams the subtree and enforces the 100 MB (bundle) limit', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const a = await client.folder(root, 'zipme');
    const sub = await client.folder(a.id, 'sub');
    await client.folder(a.id, 'empty');
    await client.file(a.id, 'one.md', 'one');
    await client.file(sub.id, 'two.csv', 'a,b\n1,2\n');
    await client.file(sub.id, 'img.png', new Uint8Array([1, 2, 3, 4]));
    const z = await client.get(`/api/folders/${a.id}/zip`);
    expect(z.status).toBe(200);
    expect(z.headers.get('content-type')).toBe('application/zip');
    const { unzipSync, strFromU8 } = await import('fflate');
    const out = unzipSync(z.bytes);
    expect(Object.keys(out).sort()).toEqual([
      'empty/',
      'one.md',
      'sub/',
      'sub/img.png',
      'sub/two.csv',
    ]);
    expect(strFromU8(out['one.md']!)).toBe('one');
    expect([...out['sub/img.png']!]).toEqual([1, 2, 3, 4]);
    // too large: 4 files of 90 KB > the 300 KB test limit
    const big = await client.folder(root, 'big');
    for (let i = 0; i < 4; i++) await client.file(big.id, `f${i}.bin`, new Uint8Array(90_000));
    const r = await client.get(`/api/folders/${big.id}/zip`);
    expect(r.status).toBe(413);
    expect(r.json.error.code).toBe('bundle_too_large');
    expect(r.json.error.details.limit).toBe(300_000);
  });
});
