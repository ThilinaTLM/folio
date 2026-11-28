import { newId } from '@folio/shared';
import { describe, expect, it } from 'vitest';
import { E, newMember, rawFetch, rootOf, APP } from './helpers.ts';

const rev = (r: { headers: Headers }) => Number(r.headers.get('folio-tree-rev'));
const sha = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
const keysOf = async (id: string) =>
  (await E.BUCKET.list({ prefix: `files/${id}/` })).objects.map((o) => o.key);

describe('files', () => {
  it('create with a raw body and client id; meta; content with ETag/304', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const id = newId('f');
    const r = await client.req(
      'POST',
      `/api/files?id=${id}&folder_id=${root}&name=${encodeURIComponent('Plan ✓.md')}`,
      { body: '# Hello' },
    );
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({
      id,
      kind: 'markdown',
      size: 7,
      name: 'Plan ✓.md',
      updated_by_user_id: me.user.id,
      updated_by_share_id: null,
    });
    expect(r.json.hash).toBe(await sha('# Hello'));
    expect(await keysOf(id)).toEqual([`files/${id}/c/${r.json.hash}`]);
    expect((await client.get(`/api/files/${id}`)).json.id).toBe(id);
    const c = await client.get(`/api/files/${id}/content`);
    expect(c.text).toBe('# Hello');
    expect(c.headers.get('etag')).toBe(`"${r.json.hash}"`);
    expect(c.headers.get('cache-control')).toBe('private, no-cache');
    expect(c.headers.get('x-content-type-options')).toBe('nosniff');
    expect(c.headers.get('content-disposition')).toMatch(/^attachment/); // markdown is not an inline-safe type
    const nm = await client.get(`/api/files/${id}/content`, {
      headers: { 'if-none-match': c.headers.get('etag')! },
    });
    expect(nm.status).toBe(304);
    const dup = await client.req('POST', `/api/files?id=${id}&folder_id=${root}&name=other.md`, {
      body: 'x',
    });
    expect(dup.json.error.code).toBe('id_conflict');
    expect(
      (await client.req('POST', `/api/files?id=f_bad&folder_id=${root}&name=o.md`, { body: 'x' }))
        .status,
    ).toBe(400);
    const img = await client.file(root, 'pic.png', new Uint8Array([137, 80]));
    const ir = await client.get(`/api/files/${img.id}/content`);
    expect(ir.headers.get('content-type')).toBe('image/png');
    expect(ir.headers.get('content-disposition')).toMatch(/^inline/);
    const svg = await client.file(root, 'x.svg', '<svg onload=alert(1)/>');
    expect(
      (await client.get(`/api/files/${svg.id}/content`)).headers.get('content-disposition'),
    ).toMatch(/^attachment/);
  });

  it('kinds: explicit kind must match the name; rename must keep the kind', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const bad = await client.req('POST', `/api/files?folder_id=${root}&name=a.csv&kind=markdown`, {
      body: '',
    });
    expect(bad.json.error.code).toBe('kind_mismatch');
    const f = await client.file(root, 'a.csv', 'a,b');
    expect(f).toBeTruthy();
    const csv = (await client.tree()).files[0]!;
    expect((csv as any).kind).toBe('sheet');
    expect((await client.patch(`/api/files/${csv.id}`, { name: 'a.md' })).json.error.code).toBe(
      'kind_mismatch',
    );
    expect((await client.patch(`/api/files/${csv.id}`, { name: 'b.CSV' })).status).toBe(200);
    expect(
      (await client.patch(`/api/files/${csv.id}`, { name: 'b.csv', description: null })).json
        .description,
    ).toBeNull();
  });

  it('PUT content: last write wins, `unchanged`, blob order and old blob cleanup', async () => {
    const { client, me } = await newMember();
    const f = await client.file(rootOf(me), 'w.md', 'one');
    const r1 = await client.put(`/api/files/${f.id}/content`, 'two');
    expect(r1.status).toBe(200);
    expect(r1.json.unchanged).toBe(false);
    expect(r1.json.file.hash).toBe(await sha('two'));
    expect(r1.json.file.size).toBe(3);
    expect(await keysOf(f.id)).toEqual([`files/${f.id}/c/${await sha('two')}`]); // old blob deleted
    expect((await client.get(`/api/files/${f.id}/content`)).text).toBe('two');
    const same = await client.put(`/api/files/${f.id}/content`, 'two');
    expect(same.json.unchanged).toBe(true);
    expect(same.headers.get('folio-tree-rev')).toBeNull();
    // two "concurrent" writers: the last one wins, no version check
    await Promise.all([
      client.put(`/api/files/${f.id}/content`, 'A'),
      client.put(`/api/files/${f.id}/content`, 'B'),
    ]);
    const final = (await client.get(`/api/files/${f.id}/content`)).text;
    expect(['A', 'B']).toContain(final);
    expect((await keysOf(f.id)).length).toBeLessThanOrEqual(2);
    expect((await client.put(`/api/files/${newId('f')}/content`, 'x')).status).toBe(404);
  });

  it('size limits: Content-Length first, then bytes counted; nothing stored', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const before = (await E.BUCKET.list({ prefix: 'files/' })).objects.length;
    const big = new Uint8Array(100_001);
    const r = await client.req('POST', `/api/files?folder_id=${root}&name=big.bin`, { body: big });
    expect(r.status).toBe(413);
    expect(r.json.error.code).toBe('file_too_large');
    expect(r.json.error.details).toEqual({ limit: 100_000, size: 100_001 });
    // declared too large, body small: rejected on the header alone
    const declared = await rawFetch(`${APP}/api/files?folder_id=${root}&name=d.bin`, {
      method: 'POST',
      headers: { cookie: client.cookie, 'x-folio-client': 'web', 'content-length': '5000000' },
      body: 'tiny',
    });
    expect(declared.status).toBe(413);
    expect(((await declared.json()) as any).error.details).toEqual({
      limit: 100_000,
      size: 5_000_000,
    });
    // lying Content-Length: header says 10 bytes, the body is far larger
    const lying = await rawFetch(`${APP}/api/files?folder_id=${root}&name=l.bin`, {
      method: 'POST',
      headers: { cookie: client.cookie, 'x-folio-client': 'web', 'content-length': '10' },
      body: new Uint8Array(250_000),
    });
    expect(lying.status).toBe(413);
    const lj = (await lying.json()) as any;
    expect(lj.error.code).toBe('file_too_large');
    expect(lj.error.details.limit).toBe(100_000);
    expect(lj.error.details.size).toBeGreaterThan(100_000);
    // a stream without any Content-Length
    const stream = new ReadableStream({
      start(c) {
        for (let i = 0; i < 5; i++) c.enqueue(new Uint8Array(30_000));
        c.close();
      },
    });
    const chunked = await rawFetch(`${APP}/api/files?folder_id=${root}&name=s.bin`, {
      method: 'POST',
      headers: { cookie: client.cookie, 'x-folio-client': 'web' },
      body: stream,
      // @ts-expect-error workerd
      duplex: 'half',
    });
    expect(chunked.status).toBe(413);
    expect((await E.BUCKET.list({ prefix: 'files/' })).objects.length).toBe(before);
    expect((await client.tree()).files).toHaveLength(0);
    // exactly at the limit is fine; an over-limit save keeps the old content
    const ok = await client.req('POST', `/api/files?folder_id=${root}&name=ok.bin`, {
      body: new Uint8Array(100_000),
    });
    expect(ok.status).toBe(201);
    const over = await client.put(`/api/files/${ok.json.id}/content`, new Uint8Array(100_001));
    expect(over.status).toBe(413);
    expect((await client.get(`/api/files/${ok.json.id}`)).json.size).toBe(100_000);
    // copy of an existing file stays allowed
    expect((await client.post(`/api/files/${ok.json.id}/copy`, {})).status).toBe(201);
  });
});

describe('trash', () => {
  it('trash a file: gone from the tree, listed, name freed, restore brings it back', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const f = await client.file(root, 'gone.md', 'bye');
    const d = await client.del(`/api/files/${f.id}`);
    expect(d.status).toBe(204);
    expect(rev(d)).toBeGreaterThan(0);
    expect((await client.tree()).files).toHaveLength(0);
    expect((await client.get(`/api/files/${f.id}`)).status).toBe(404);
    expect((await client.del(`/api/files/${f.id}`)).status).toBe(404);
    await client.file(root, 'gone.md', 'new one'); // the name is free again
    const list = await client.get('/api/trash');
    expect(list.json.entries).toHaveLength(1);
    expect(list.json.entries[0]).toMatchObject({
      original_path: '/',
      count: 1,
      item: { type: 'file', id: f.id },
    });
    const r = await client.post(`/api/trash/${f.id}/restore`);
    expect(r.status).toBe(200);
    expect(r.json.restored_to_root).toBe(false);
    expect(r.json.item.name).toBe('gone restored.md'); // a clash is resolved by renaming the restored item
    expect((await client.get(`/api/files/${f.id}/content`)).text).toBe('bye');
    expect((await client.get('/api/trash')).json.entries).toHaveLength(0);
  });

  it('folder trash is one batch; restore by batch; earlier items stay trashed', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const a = await client.folder(root, 'a');
    const b = await client.folder(a.id, 'b');
    const early = await client.file(a.id, 'early.md');
    const keep = await client.file(b.id, 'keep.md');
    await client.del(`/api/files/${early.id}`); // trashed on its own first
    const del = await client.del(`/api/folders/${a.id}`);
    expect(del.status).toBe(204);
    const t = await client.tree();
    expect(t.folders.map((f) => f.id)).toEqual([root]);
    expect(t.files).toHaveLength(0);
    const list = (await client.get('/api/trash')).json.entries;
    expect(list).toHaveLength(2); // the folder batch and the early file
    const fe = list.find((e: any) => e.item.id === a.id);
    expect(fe.count).toBe(3); // a, b, keep.md
    expect(list.find((e: any) => e.item.id === early.id).original_path).toBe('/a');
    const r = await client.post(`/api/trash/${fe.batch_id}/restore`);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ count: 3, restored_to_root: false });
    const t2 = await client.tree();
    expect(t2.folders.map((f) => f.name).sort()).toEqual(['', 'a', 'b']);
    expect(t2.files.map((f) => f.id)).toEqual([keep.id]); // early.md stays in the trash
    const left = (await client.get('/api/trash')).json.entries;
    expect(left.map((e: any) => e.item.id)).toEqual([early.id]);
    // the early file's folder is live again, so it restores in place
    expect((await client.post(`/api/trash/${early.id}/restore`)).json.restored_to_root).toBe(false);
  });

  it('restore goes to the root when the original parent is gone', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const a = await client.folder(root, 'a');
    const f = await client.file(a.id, 'f.md');
    await client.del(`/api/files/${f.id}`);
    await client.del(`/api/folders/${a.id}`); // the parent goes too, in another batch
    const r = await client.post(`/api/trash/${f.id}/restore`);
    expect(r.json.restored_to_root).toBe(true);
    expect((await client.tree()).files.find((x) => x.id === f.id)!.folder_id).toBe(root);
    // and a trashed folder whose parent was purged
    const p = await client.folder(root, 'p');
    const c = await client.folder(p.id, 'c');
    await client.del(`/api/folders/${c.id}`);
    await client.del(`/api/folders/${p.id}`);
    const entries = (await client.get('/api/trash')).json.entries;
    const batch = entries.find((e: any) => e.item.id === c.id).batch_id;
    const rr = await client.post(`/api/trash/${batch}/restore`);
    expect(rr.json.restored_to_root).toBe(true);
    expect(rr.json.item.parent_id).toBe(root);
    expect((await client.post('/api/trash/t_01ARZ3NDEKTSV4RRFFQ69G5FAV/restore')).status).toBe(404);
  });

  it('permanent delete and empty trash remove rows and blobs', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const f = await client.file(root, 'p.md', 'x');
    const g = await client.file(root, 'q.md', 'y');
    const d = await client.folder(root, 'dir');
    const h = await client.file(d.id, 'h.md', 'z');
    expect((await client.del(`/api/files/${f.id}?permanent=1`)).status).toBe(204);
    expect(await keysOf(f.id)).toEqual([]);
    expect((await client.get(`/api/files/${f.id}`)).status).toBe(404);
    await client.del(`/api/files/${g.id}`);
    await client.del(`/api/folders/${d.id}`);
    const e = await client.del('/api/trash');
    expect(e.status).toBe(200);
    expect(e.json.deleted).toBe(3); // q.md, dir, h.md
    expect(rev(e)).toBeGreaterThan(0);
    expect((await client.get('/api/trash')).json.entries).toEqual([]);
    expect(await keysOf(g.id)).toEqual([]);
    expect(await keysOf(h.id)).toEqual([]);
  });

  it('DELETE /api/trash/:id permanently deletes one item or batch, and nothing else', async () => {
    const { client, me } = await newMember();
    const root = rootOf(me);
    const a = await client.folder(root, 'a');
    const inA = await client.file(a.id, 'in.md', 'x');
    const lone = await client.file(root, 'lone.md', 'y');
    const other = await client.file(root, 'other.md', 'z');
    await client.del(`/api/folders/${a.id}`);
    await client.del(`/api/files/${lone.id}`);
    await client.del(`/api/files/${other.id}`);
    const before = (await client.tree()).rev;
    const d = await client.del(`/api/trash/${lone.id}`);
    expect(d.status).toBe(204);
    expect(rev(d)).toBe(before + 1);
    expect(await keysOf(lone.id)).toEqual([]);
    expect(
      await E.DB.prepare('SELECT id FROM files WHERE id = ?').bind(lone.id).first(),
    ).toBeNull();
    // a folder takes its whole batch with it
    const batch = (await client.get('/api/trash')).json.entries.find(
      (e: any) => e.item.id === a.id,
    ).batch_id;
    expect((await client.del(`/api/trash/${batch}`)).status).toBe(204);
    expect(await keysOf(inA.id)).toEqual([]);
    expect(await E.DB.prepare('SELECT id FROM folders WHERE id = ?').bind(a.id).first()).toBeNull();
    // the untouched item remains; repeats and live items are 404
    expect((await client.get('/api/trash')).json.entries.map((e: any) => e.item.id)).toEqual([
      other.id,
    ]);
    expect((await client.del(`/api/trash/${lone.id}`)).status).toBe(404);
    const live = await client.file(root, 'live.md');
    expect((await client.del(`/api/trash/${live.id}`)).status).toBe(404);
    // another user's trash is out of reach
    const stranger = await newMember();
    expect((await stranger.client.del(`/api/trash/${other.id}`)).status).toBe(404);
    expect((await client.get('/api/trash')).json.entries).toHaveLength(1);
  });
});
