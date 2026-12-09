import { QUICK_SHARES_FOLDER_ICON, QUICK_SHARES_FOLDER_NAME } from '@folio/shared';
import { describe, expect, it } from 'vitest';
import { Client, E, newMember, rootOf } from './helpers.ts';

const rev = (r: { headers: Headers }) => Number(r.headers.get('folio-tree-rev'));
const ensure = (c: Client) => c.post('/api/folders/quick-shares');

describe('Quick Shares folder', () => {
  it('is created on first use under the root, pinned, and returned as-is afterwards', async () => {
    const { client, me } = await newMember();
    const before = (await client.tree()).rev;
    const r = await ensure(client);
    expect(r.status, r.text).toBe(201);
    expect(r.json).toMatchObject({
      parent_id: rootOf(me),
      name: QUICK_SHARES_FOLDER_NAME,
      icon: QUICK_SHARES_FOLDER_ICON,
      builtin: 'quick_shares',
    });
    expect(r.json.pinned_at).not.toBeNull();
    expect(rev(r)).toBe(before + 1);

    const again = await ensure(client);
    expect(again.status).toBe(200);
    expect(again.json.id).toBe(r.json.id);
    expect(again.headers.get('folio-tree-rev')).toBeNull();
    const tree = await client.tree();
    expect(tree.rev).toBe(before + 1);
    const inTree = tree.folders.find((f) => f.id === r.json.id) as any;
    expect(inTree.builtin).toBe('quick_shares');
    // ordinary folders carry builtin: null
    expect((tree.folders.find((f) => f.id === rootOf(me)) as any).builtin).toBeNull();
  });

  it('is per user', async () => {
    const a = await newMember();
    const b = await newMember();
    const ra = await ensure(a.client);
    const rb = await ensure(b.client);
    expect(ra.json.id).not.toBe(rb.json.id);
    expect(rb.json.parent_id).toBe(rootOf(b.me));
  });

  it('adopts a live root folder named Quick Shares, keeping its metadata', async () => {
    const { client, me } = await newMember();
    const mine = await client.folder(rootOf(me), QUICK_SHARES_FOLDER_NAME, { icon: '📦' });
    await client.file(mine.id, 'old.md', '# old');
    const r = await ensure(client);
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ id: mine.id, builtin: 'quick_shares', icon: '📦' });
    expect(r.json.pinned_at).not.toBeNull();
    expect((await ensure(client)).json.id).toBe(mine.id);
  });

  it('does not adopt a nested folder, and steps around a file holding the name', async () => {
    const { client, me } = await newMember();
    const sub = await client.folder(rootOf(me), 'sub');
    const nested = await client.folder(sub.id, QUICK_SHARES_FOLDER_NAME);
    await client.file(rootOf(me), QUICK_SHARES_FOLDER_NAME, 'a file with that name');
    const r = await ensure(client);
    expect(r.status).toBe(201);
    expect(r.json.id).not.toBe(nested.id);
    expect(r.json.parent_id).toBe(rootOf(me));
    expect(r.json.name).toBe(`${QUICK_SHARES_FOLDER_NAME} copy`);
  });

  it('concurrent first calls end with one folder', async () => {
    const { client, me } = await newMember();
    const rs = await Promise.all([ensure(client), ensure(client), ensure(client)]);
    for (const r of rs) expect(r.status, r.text).toBeLessThan(300);
    expect(new Set(rs.map((r) => r.json.id)).size).toBe(1);
    const rows = await E.DB.prepare(
      "SELECT count(*) AS n FROM folders WHERE owner_id = ? AND builtin = 'quick_shares'",
    )
      .bind(me.user.id)
      .first<{ n: number }>();
    expect(rows!.n).toBe(1);
  });

  it('cannot be renamed, moved, trashed or copied; metadata and contents stay editable', async () => {
    const { client, me } = await newMember();
    const qs = (await ensure(client)).json;
    const other = await client.folder(rootOf(me), 'other');
    const code = (r: { json: any }) => r.json?.error?.code;

    const rename = await client.patch(`/api/folders/${qs.id}`, { name: 'Elsewhere' });
    expect(rename.status).toBe(409);
    expect(code(rename)).toBe('builtin_folder');
    expect(code(await client.patch(`/api/folders/${qs.id}`, { parent_id: other.id }))).toBe(
      'builtin_folder',
    );
    expect(code(await client.del(`/api/folders/${qs.id}`))).toBe('builtin_folder');
    expect(code(await client.post(`/api/folders/${qs.id}/copy`, { parent_id: other.id }))).toBe(
      'builtin_folder',
    );

    // no-op name/parent and metadata are fine
    const meta = await client.patch(`/api/folders/${qs.id}`, {
      name: qs.name,
      parent_id: qs.parent_id,
      color: 'blue',
      icon: '✨',
      description: 'links',
      pinned: false,
    });
    expect(meta.status, meta.text).toBe(200);
    expect(meta.json).toMatchObject({ color: 'blue', icon: '✨', builtin: 'quick_shares' });

    // contents: create, move in and out, trash
    const f = await client.file(qs.id, 'notes.md', '# hi');
    const sub = await client.folder(qs.id, 'docs');
    expect((await client.patch(`/api/files/${f.id}`, { folder_id: other.id })).status).toBe(200);
    expect((await client.patch(`/api/folders/${other.id}`, { parent_id: qs.id })).status).toBe(200);
    expect((await client.del(`/api/folders/${sub.id}`)).status).toBe(204);

    const tree = await client.tree();
    expect(tree.folders.find((x) => x.id === qs.id)).toMatchObject({
      name: QUICK_SHARES_FOLDER_NAME,
      parent_id: rootOf(me),
    });
  });

  it('copies of folders inside it are ordinary folders', async () => {
    const { client, me } = await newMember();
    const qs = (await ensure(client)).json;
    const inner = await client.folder(qs.id, 'inner');
    const c = await client.post(`/api/folders/${inner.id}/copy`, { parent_id: rootOf(me) });
    expect(c.status, c.text).toBe(201);
    for (const f of c.json.folders) expect(f.builtin).toBeNull();
  });

  it('a guest with an edit link on My Files cannot trash it', async () => {
    const { client, me } = await newMember();
    const qs = (await ensure(client)).json;
    const s = await client.post('/api/shares', { target_id: rootOf(me), permission: 'edit' });
    expect(s.status, s.text).toBe(201);
    const guest = new Client();
    const r = await guest.del(`/api/public/${s.json.token}/folders/${qs.id}`);
    expect(r.status).toBe(409);
    expect(r.json.error.code).toBe('builtin_folder');
  });

  it('works with a write API token and refuses a read token', async () => {
    const { client } = await newMember();
    const mk = async (scope: 'read' | 'write') =>
      (await client.post('/api/tokens', { name: scope, scope })).json.token as string;
    const write = Object.assign(new Client(), { bearer: await mk('write') });
    const read = Object.assign(new Client(), { bearer: await mk('read') });
    expect((await read.post('/api/folders/quick-shares')).status).toBe(403);
    const r = await write.post('/api/folders/quick-shares');
    expect(r.status, r.text).toBe(201);
    expect(r.json.builtin).toBe('quick_shares');
  });
});
