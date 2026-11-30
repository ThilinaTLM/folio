import { newId } from '@folio/shared';
import { describe, expect, it } from 'vitest';
import { Client, E, newMember, rootOf } from './helpers.ts';

const rev = (r: { headers: Headers }) => Number(r.headers.get('folio-tree-rev'));
const pub = new Client(false); // no cookies, no CSRF header: guests are anonymous

async function setup() {
  const owner = await newMember();
  const root = rootOf(owner.me);
  const shared = await owner.client.folder(root, 'shared');
  const sub = await owner.client.folder(shared.id, 'sub');
  const inside = await owner.client.file(shared.id, 'inside.md', 'inside');
  const deep = await owner.client.file(sub.id, 'deep.md', 'deep');
  const outside = await owner.client.file(root, 'outside.md', 'outside');
  return { owner, root, shared, sub, inside, deep, outside };
}
const share = async (c: Client, target: string, permission = 'view', extra: object = {}) => {
  const r = await c.post('/api/shares', { target_id: target, permission, ...extra });
  expect(r.status, r.text).toBeLessThan(300);
  return r.json as { share: { id: string }; token: string | null; reused: boolean };
};

describe('shares API', () => {
  it('create returns the token; the row holds a hash and ciphertext; tree carries markers; reuse', async () => {
    const { owner, shared } = await setup();
    const c = owner.client;
    const before = (await c.tree()).rev;
    const r = await c.post('/api/shares', {
      target_id: shared.id,
      permission: 'edit',
      label: 'team',
    });
    expect(r.status).toBe(201);
    expect(r.json.token).toMatch(/^fols_[A-Za-z0-9_-]{43}$/);
    expect(r.json.reused).toBe(false);
    expect(rev(r)).toBe(before + 1);
    expect(r.json.share.url).toBe(`http://localhost:5173/s/${r.json.token}`);
    const row = await E.DB.prepare('SELECT * FROM shares WHERE id = ?')
      .bind(r.json.share.id)
      .first<any>();
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.token_enc).toMatch(/^v1\.[\w-]+\.[\w-]+$/);
    expect(JSON.stringify(row)).not.toContain(r.json.token);
    expect(r.json.token.startsWith(row.token_prefix)).toBe(true);
    const t = await c.tree();
    expect(t.shares.map((s) => s.id)).toEqual([r.json.share.id]);
    expect(JSON.stringify(t)).not.toContain(r.json.token);

    const again = await c.post('/api/shares', {
      target_id: shared.id,
      permission: 'edit',
      reuse: true,
    });
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({ reused: true, token: r.json.token });
    expect(again.json.share.url).toBe(r.json.share.url);
    expect(again.json.share.id).toBe(r.json.share.id);
    const other = await c.post('/api/shares', {
      target_id: shared.id,
      permission: 'view',
      reuse: true,
    });
    expect(other.json.reused).toBe(false);
    expect(
      (await c.post('/api/shares', { target_id: shared.id, permission: 'view' })).json.share.id,
    ).not.toBe(other.json.share.id); // no reuse flag
    expect((await c.get(`/api/shares?target=${shared.id}`)).json.shares).toHaveLength(3);
    expect((await c.get(`/api/shares?target=${newId('f')}`)).json.shares).toHaveLength(0);
    expect((await c.post('/api/shares', { target_id: newId('d') })).status).toBe(404);
  });

  it('patch and revoke bump the rev; a revoked link is a 404', async () => {
    const { owner, shared } = await setup();
    const c = owner.client;
    const s = await share(c, shared.id);
    expect((await pub.get(`/api/public/${s.token}`)).status).toBe(200);
    const p = await c.patch(`/api/shares/${s.share.id}`, {
      permission: 'edit',
      label: 'L',
      expires_at: null,
    });
    expect(p.json).toMatchObject({ permission: 'edit', label: 'L' });
    expect((await pub.get(`/api/public/${s.token}`)).json.share.permission).toBe('edit');
    const d = await c.del(`/api/shares/${s.share.id}`);
    expect(d.status).toBe(204);
    expect(rev(d)).toBe((await c.tree()).rev);
    expect((await c.tree()).shares).toEqual([]);
    expect((await pub.get(`/api/public/${s.token}`)).status).toBe(404);
    expect((await c.del(`/api/shares/${s.share.id}`)).status).toBe(404);
    // someone else's share
    const s2 = await share(c, shared.id);
    const stranger = await newMember();
    expect((await stranger.client.del(`/api/shares/${s2.share.id}`)).status).toBe(404);
    expect((await stranger.client.post('/api/shares', { target_id: shared.id })).status).toBe(404);
  });
});

describe('public endpoints', () => {
  it('folder share: tree below the target, target parent_id null, file reads', async () => {
    const { owner, shared, sub, inside, deep, outside } = await setup();
    const s = await share(owner.client, shared.id);
    const r = await pub.get(`/api/public/${s.token}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    expect(r.json.share).toMatchObject({ permission: 'view', target_type: 'folder' });
    expect(r.json.target).toMatchObject({ type: 'folder', id: shared.id, parent_id: null });
    expect(r.json.tree.folders.map((f: any) => f.id)).toEqual([sub.id]);
    expect(r.json.tree.files.map((f: any) => f.id).sort()).toEqual([inside.id, deep.id].sort());
    expect(JSON.stringify(r.json)).not.toContain(outside.id);
    expect((await pub.get(`/api/public/${s.token}/files/${deep.id}/content`)).text).toBe('deep');
    const c = await pub.get(`/api/public/${s.token}/files/${inside.id}/content`);
    expect(c.headers.get('etag')).toBe(`"${inside.hash}"`);
    expect(
      (
        await pub.get(`/api/public/${s.token}/files/${inside.id}/content`, {
          headers: { 'if-none-match': `"${inside.hash}"` },
        })
      ).status,
    ).toBe(304);
  });

  it('?path= resolves folders and files below the target', async () => {
    const { owner, shared, sub, deep } = await setup();
    const s = await share(owner.client, shared.id);
    const f = await pub.get(`/api/public/${s.token}?path=/sub`);
    expect(f.json.resolved).toMatchObject({ type: 'folder', id: sub.id });
    const g = await pub.get(`/api/public/${s.token}?path=sub/deep.md`);
    expect(g.json.resolved).toMatchObject({ type: 'file', id: deep.id });
    expect((await pub.get(`/api/public/${s.token}?path=/sub/nope.md`)).status).toBe(404);
    expect((await pub.get(`/api/public/${s.token}?path=/nope/deep.md`)).status).toBe(404);
    expect((await pub.get(`/api/public/${s.token}?path=/../outside.md`)).status).toBe(404);
    expect((await pub.get(`/api/public/${s.token}?path=/`)).json.resolved).toBeUndefined();
  });

  it('file share: only that file', async () => {
    const { owner, inside, deep } = await setup();
    const s = await share(owner.client, inside.id);
    const r = await pub.get(`/api/public/${s.token}`);
    expect(r.json.target).toMatchObject({ type: 'file', id: inside.id });
    expect(r.json.tree).toBeUndefined();
    expect((await pub.get(`/api/public/${s.token}/files/${inside.id}/content`)).text).toBe(
      'inside',
    );
    expect((await pub.get(`/api/public/${s.token}/files/${deep.id}/content`)).status).toBe(404);
  });

  it('404 for unknown, malformed, expired, revoked and trashed; outside the subtree; other users', async () => {
    const { owner, root, shared, inside, outside } = await setup();
    const c = owner.client;
    expect((await pub.get('/api/public/fols_nope')).status).toBe(404);
    expect((await pub.get('/api/public/garbage')).status).toBe(404);
    const s = await share(c, shared.id);
    expect((await pub.get(`/api/public/${s.token}/files/${outside.id}/content`)).status).toBe(404);
    const stranger = await newMember();
    const theirs = await stranger.client.file(rootOf(stranger.me), 'theirs.md');
    expect((await pub.get(`/api/public/${s.token}/files/${theirs.id}/content`)).status).toBe(404);
    // expired
    const past = new Date(Date.now() - 60_000).toISOString();
    const rejected = await c.post('/api/shares', { target_id: shared.id, expires_at: past });
    expect(rejected.status).toBe(400);
    expect(rejected.json.error.code).toBe('bad_request');
    const e = await share(c, shared.id, 'view', {
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const badPatch = await c.patch(`/api/shares/${e.share.id}`, { expires_at: past });
    expect(badPatch.status).toBe(400);
    expect((await pub.get(`/api/public/${e.token}`)).status).toBe(200);
    expect((await c.patch(`/api/shares/${e.share.id}`, { expires_at: null })).status).toBe(200);
    // time passes: expired links are 404 and drop out of the tree markers
    await E.DB.prepare('UPDATE shares SET expires_at = ? WHERE id = ?')
      .bind(past, e.share.id)
      .run();
    expect((await pub.get(`/api/public/${e.token}`)).status).toBe(404);
    expect((await c.tree()).shares.some((m) => m.id === e.share.id)).toBe(false);
    const soon = await share(c, shared.id, 'view', {
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    });
    expect((await pub.get(`/api/public/${soon.token}`)).status).toBe(200);
    // trashed target (folder and file), and back again after a restore
    const fs = await share(c, inside.id);
    await c.del(`/api/files/${inside.id}`);
    expect((await pub.get(`/api/public/${fs.token}`)).status).toBe(404);
    expect((await pub.get(`/api/public/${s.token}/files/${inside.id}/content`)).status).toBe(404);
    await c.del(`/api/folders/${shared.id}`);
    expect((await pub.get(`/api/public/${s.token}`)).status).toBe(404);
    expect((await c.tree()).shares).toEqual([]);
    const batch = (await c.get('/api/trash')).json.entries.find(
      (x: any) => x.item.id === shared.id,
    ).batch_id;
    await c.post(`/api/trash/${batch}/restore`);
    expect((await pub.get(`/api/public/${s.token}`)).status).toBe(200);
    expect(root).toBeTruthy();
  });

  it('view links cannot write; file links cannot create', async () => {
    const { owner, shared, inside } = await setup();
    const v = await share(owner.client, shared.id, 'view');
    const put = await pub.put(`/api/public/${v.token}/files/${inside.id}/content`, 'hax');
    expect(put.status).toBe(403);
    expect(
      (await pub.post(`/api/public/${v.token}/folders`, { parent_id: shared.id, name: 'x' }))
        .status,
    ).toBe(403);
    expect(
      (
        await pub.req('POST', `/api/public/${v.token}/files?folder_id=${shared.id}&name=x.md`, {
          body: 'x',
        })
      ).status,
    ).toBe(403);
    expect((await pub.del(`/api/public/${v.token}/files/${inside.id}`)).status).toBe(403);
    expect((await owner.client.get(`/api/files/${inside.id}/content`)).text).toBe('inside');
    const f = await share(owner.client, inside.id, 'edit');
    expect(
      (await pub.post(`/api/public/${f.token}/folders`, { parent_id: shared.id, name: 'x' }))
        .status,
    ).toBe(403);
    expect((await pub.del(`/api/public/${f.token}/files/${inside.id}`)).status).toBe(403);
  });

  it('edit link: guest edits record the share, bump the owner rev, create, and delete to the owner trash', async () => {
    const { owner, shared, sub, inside, outside } = await setup();
    const c = owner.client;
    const e = await share(c, shared.id, 'edit');
    let expected = (await c.tree()).rev;

    const put = await pub.put(`/api/public/${e.token}/files/${inside.id}/content`, 'guest edit');
    expect(put.status).toBe(200);
    expect(put.json.file).toMatchObject({
      updated_by_share_id: e.share.id,
      updated_by_user_id: null,
    });
    expect(rev(put)).toBe(++expected);
    expect((await c.tree()).rev).toBe(expected);
    expect((await c.get(`/api/files/${inside.id}/content`)).text).toBe('guest edit');
    expect(
      (await pub.put(`/api/public/${e.token}/files/${inside.id}/content`, 'guest edit')).json
        .unchanged,
    ).toBe(true);

    const nf = await pub.req(
      'POST',
      `/api/public/${e.token}/files?folder_id=${sub.id}&name=new.md`,
      { body: 'made by guest' },
    );
    expect(nf.status).toBe(201);
    expect(nf.json.updated_by_share_id).toBe(e.share.id);
    expect(rev(nf)).toBe(++expected);
    const nd = await pub.post(`/api/public/${e.token}/folders`, {
      parent_id: shared.id,
      name: 'guest-dir',
    });
    expect(nd.status).toBe(201);
    expect(rev(nd)).toBe(++expected);
    expect(
      (
        await pub.post(`/api/public/${e.token}/folders`, {
          parent_id: shared.id,
          name: 'guest-dir',
        })
      ).status,
    ).toBe(409);
    expect((await c.tree()).folders.some((f) => f.name === 'guest-dir')).toBe(true);

    // outside the shared folder
    expect((await pub.put(`/api/public/${e.token}/files/${outside.id}/content`, 'x')).status).toBe(
      404,
    );
    expect(
      (
        await pub.post(`/api/public/${e.token}/folders`, {
          parent_id: rootOf(owner.me),
          name: 'esc',
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await pub.req(
          'POST',
          `/api/public/${e.token}/files?folder_id=${rootOf(owner.me)}&name=esc.md`,
          { body: 'x' },
        )
      ).status,
    ).toBe(404);
    expect((await pub.del(`/api/public/${e.token}/files/${outside.id}`)).status).toBe(404);
    // size limit applies to guests too
    expect(
      (await pub.put(`/api/public/${e.token}/files/${inside.id}/content`, new Uint8Array(100_001)))
        .status,
    ).toBe(413);

    // delete goes to the owner's trash, not away
    const del = await pub.del(`/api/public/${e.token}/files/${nf.json.id}`);
    expect(del.status).toBe(204);
    expect(rev(del)).toBe(++expected);
    const delDir = await pub.del(`/api/public/${e.token}/folders/${sub.id}`);
    expect(delDir.status).toBe(204);
    expected++;
    const trash = (await c.get('/api/trash')).json.entries.map((x: any) => x.item.id);
    expect(trash).toContain(sub.id);
    expect(trash).toContain(nf.json.id);
    expect((await c.tree()).rev).toBe(expected);
    // the shared root cannot be deleted by a guest
    expect((await pub.del(`/api/public/${e.token}/folders/${shared.id}`)).status).toBe(403);
    // and the owner can bring it back
    const batch = (await c.get('/api/trash')).json.entries.find(
      (x: any) => x.item.id === sub.id,
    ).batch_id;
    expect((await c.post(`/api/trash/${batch}/restore`)).status).toBe(200);
  });
});

describe('showing share links again', () => {
  it('lists urls for the owner only; never in the tree or public responses', async () => {
    const { owner, shared, inside } = await setup();
    const c = owner.client;
    const s = await share(c, shared.id);
    const list = (await c.get('/api/shares')).json.shares;
    expect(list[0].url).toBe(`http://localhost:5173/s/${s.token}`);
    expect(JSON.stringify(await c.tree())).not.toContain(s.token!);
    const p = await pub.get(`/api/public/${s.token}`);
    expect(JSON.stringify(p.json)).not.toContain('url');
    const f = await share(c, inside.id, 'edit');
    expect(JSON.stringify((await pub.get(`/api/public/${f.token}`)).json)).not.toContain(f.token!);
  });

  it('old rows and a rotated or missing key give url null, but links still work', async () => {
    const { owner, shared } = await setup();
    const c = owner.client;
    const s = await share(c, shared.id);
    c.env = { SHARE_TOKEN_KEY: 'rotated' };
    expect((await c.get('/api/shares')).json.shares[0].url).toBeNull();
    const reuse = await c.post('/api/shares', { target_id: shared.id, reuse: true });
    expect(reuse.json).toMatchObject({ reused: true, token: null });
    c.env = { SHARE_TOKEN_KEY: undefined };
    expect((await c.get('/api/shares')).json.shares[0].url).toBeNull();
    const fresh = await share(c, shared.id, 'edit');
    expect(fresh.token).toMatch(/^fols_/);
    const row = await E.DB.prepare('SELECT token_enc FROM shares WHERE id = ?')
      .bind(fresh.share.id)
      .first<any>();
    expect(row.token_enc).toBeNull();
    c.env = undefined;
    await E.DB.prepare('UPDATE shares SET token_enc = NULL WHERE id = ?').bind(s.share.id).run();
    const listed = (await c.get('/api/shares')).json.shares as { id: string; url: string | null }[];
    expect(listed.find((x) => x.id === s.share.id)!.url).toBeNull();
    expect((await pub.get(`/api/public/${s.token}`)).status).toBe(200);
    expect((await pub.get(`/api/public/${fresh.token}`)).status).toBe(200);
  });

  it('a ciphertext moved to another row does not decrypt', async () => {
    const { owner, shared, inside } = await setup();
    const c = owner.client;
    const a = await share(c, shared.id);
    const b = await share(c, inside.id);
    await E.DB.prepare(
      'UPDATE shares SET token_enc = (SELECT token_enc FROM shares WHERE id = ?) WHERE id = ?',
    )
      .bind(a.share.id, b.share.id)
      .run();
    const listed = (await c.get('/api/shares')).json.shares as { id: string; url: string | null }[];
    expect(listed.find((x) => x.id === b.share.id)!.url).toBeNull();
  });
});
