import { newId } from '@folio/shared';
import { describe, expect, it } from 'vitest';
import { Client, E, adminClient, newMember, rootOf } from './helpers.ts';

async function token(c: Client, scope: 'read' | 'write', extra: object = {}) {
  const r = await c.post('/api/tokens', { name: `cli ${scope}`, scope, ...extra });
  expect(r.status, r.text).toBe(201);
  return r.json as { token: string; api_token: { id: string; token_prefix: string } };
}
const bearer = (t: string) => Object.assign(new Client(), { bearer: t });

describe('API tokens: management', () => {
  it('create shows the token once and stores only a hash; list and revoke', async () => {
    const { client } = await newMember();
    const t = await token(client, 'write');
    expect(t.token).toMatch(/^folt_[A-Za-z0-9_-]{43}$/);
    expect(t.token.startsWith(t.api_token.token_prefix)).toBe(true);
    const row = await E.DB.prepare('SELECT * FROM api_tokens WHERE id = ?')
      .bind(t.api_token.id)
      .first<any>();
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(t.token);
    const list = await client.get('/api/tokens');
    expect(list.json.tokens.map((x: any) => x.id)).toEqual([t.api_token.id]);
    expect(JSON.stringify(list.json)).not.toContain(t.token);
    expect((await client.del(`/api/tokens/${t.api_token.id}`)).status).toBe(204);
    expect((await client.get('/api/tokens')).json.tokens).toEqual([]);
    expect((await bearer(t.token).get('/api/tree')).status).toBe(401);
    expect((await client.del(`/api/tokens/${t.api_token.id}`)).status).toBe(404);
  });

  it('validates the body and keeps tokens per user', async () => {
    const { client } = await newMember();
    expect((await client.post('/api/tokens', { name: ' ', scope: 'write' })).status).toBe(400);
    expect((await client.post('/api/tokens', { name: 'x', scope: 'admin' })).status).toBe(400);
    const past = new Date(Date.now() - 1000).toISOString();
    expect(
      (await client.post('/api/tokens', { name: 'x', scope: 'read', expires_at: past })).status,
    ).toBe(400);
    const t = await token(client, 'read');
    const other = await newMember();
    expect((await other.client.del(`/api/tokens/${t.api_token.id}`)).status).toBe(404);
    expect((await other.client.get('/api/tokens')).json.tokens).toEqual([]);
    expect((await client.del(`/api/tokens/${newId('k')}`)).status).toBe(404);
  });
});

describe('API tokens: authentication', () => {
  it('a write token acts as its user; me reports the token', async () => {
    const { client, me } = await newMember();
    const t = await token(client, 'write');
    const b = bearer(t.token);
    const m = await b.get('/api/me');
    expect(m.status).toBe(200);
    expect(m.json.user.id).toBe(me.user.id);
    expect(m.json.token).toMatchObject({ id: t.api_token.id, scope: 'write', expires_at: null });
    expect((await client.get('/api/me')).json.token).toBeUndefined();
    const f = await b.file(rootOf(me), 'from-cli.md', '# hi');
    expect((await client.get(`/api/files/${f.id}/content`)).text).toBe('# hi');
    const s = await b.post('/api/shares', { target_id: f.id });
    expect(s.status).toBe(201);
    expect(s.json.share.url).toContain(s.json.token);
    expect((await b.req('DELETE', `/api/files/${f.id}`)).status).toBeLessThan(300);
    const used = await E.DB.prepare('SELECT last_used_at FROM api_tokens WHERE id = ?')
      .bind(t.api_token.id)
      .first<any>();
    expect(used.last_used_at).not.toBeNull();
  });

  it('refuses admin, token management, profile and password routes', async () => {
    const { client: admin } = await adminClient();
    const t = await token(admin, 'write');
    const b = bearer(t.token);
    expect((await b.get('/api/admin/users')).status).toBe(403);
    expect((await b.post('/api/admin/invites', { email: 'x@example.com' })).status).toBe(403);
    expect((await b.get('/api/tokens')).status).toBe(403);
    expect((await b.post('/api/tokens', { name: 'more', scope: 'write' })).status).toBe(403);
    expect((await b.patch('/api/me', { name: 'Hacked' })).status).toBe(403);
    expect(
      (await b.post('/api/me/password', { current_password: 'x', new_password: 'y'.repeat(12) }))
        .status,
    ).toBe(403);
    await admin.del(`/api/tokens/${t.api_token.id}`);
  });

  it('a read token can only read and never sees edit links', async () => {
    const { client, me } = await newMember();
    const f = await client.file(rootOf(me), 'doc.md', 'doc');
    const view = (await client.post('/api/shares', { target_id: f.id })).json;
    const edit = (await client.post('/api/shares', { target_id: f.id, permission: 'edit' })).json;
    const b = bearer((await token(client, 'read')).token);
    expect((await b.get('/api/tree')).status).toBe(200);
    expect((await b.get(`/api/files/${f.id}/content`)).text).toBe('doc');
    expect((await b.put(`/api/files/${f.id}/content`, 'x')).status).toBe(403);
    expect((await b.post('/api/folders', { parent_id: rootOf(me), name: 'x' })).status).toBe(403);
    expect((await b.post('/api/shares', { target_id: f.id })).status).toBe(403);
    const shares = (await b.get('/api/shares')).json.shares as { id: string; url: string | null }[];
    expect(shares.find((s) => s.id === view.share.id)!.url).toContain(view.token);
    expect(shares.find((s) => s.id === edit.share.id)!.url).toBeNull();
    expect(JSON.stringify(shares)).not.toContain(edit.token);
  });

  it('rejects bad, expired and revoked tokens, and cookie CSRF still applies', async () => {
    const { client, me } = await newMember();
    for (const bad of ['folt_nope', 'fols_nope', 'garbage', ''])
      expect((await bearer(bad).get('/api/tree')).status).toBe(401);
    const t = await token(client, 'write', {
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    });
    await E.DB.prepare('UPDATE api_tokens SET expires_at = ? WHERE id = ?')
      .bind(new Date(Date.now() - 1000).toISOString(), t.api_token.id)
      .run();
    expect((await bearer(t.token).get('/api/tree')).status).toBe(401);
    // a bearer token never bypasses CSRF: the header is still required on writes
    const w = await token(client, 'write');
    const noCsrf = Object.assign(new Client(false), { bearer: w.token });
    expect((await noCsrf.post('/api/folders', { parent_id: rootOf(me), name: 'x' })).status).toBe(
      403,
    );
  });

  it('a password change revokes every token', async () => {
    const { client } = await newMember();
    const t = await token(client, 'write');
    const r = await client.post('/api/me/password', {
      current_password: 'member-password-1',
      new_password: 'member-password-2',
    });
    expect(r.status).toBe(204);
    expect((await bearer(t.token).get('/api/me')).status).toBe(401);
    expect((await client.get('/api/tokens')).json.tokens).toEqual([]);
  });

  it('deleting a user deletes their tokens', async () => {
    const { client: admin } = await adminClient();
    const m = await newMember();
    const t = await token(m.client, 'write');
    expect((await admin.del(`/api/admin/users/${m.me.user.id}`)).status).toBe(204);
    const n = await E.DB.prepare('SELECT count(*) AS n FROM api_tokens WHERE user_id = ?')
      .bind(m.me.user.id)
      .first<any>();
    expect(n.n).toBe(0);
    expect((await bearer(t.token).get('/api/me')).status).toBe(401);
  });
});
