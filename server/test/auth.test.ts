import { describe, expect, it } from 'vitest';
import { Client, adminClient, newMember, rawFetch, APP } from './helpers.ts';

describe('auth', () => {
  it('bootstraps the admin on first login and returns me with limits', async () => {
    const { client, me } = await adminClient();
    expect(me.user.role).toBe('admin');
    expect(me.user.root_folder_id).toMatch(/^d_/);
    expect(me.limits.max_file_bytes).toBe(100_000);
    const r = await client.get('/api/me');
    expect(r.status).toBe(200);
    expect(r.json.user.email).toBe('admin@folio.local');
  });

  it('sets an HttpOnly SameSite=Lax cookie', async () => {
    const res = await rawFetch(APP + '/api/auth/login', {
      method: 'POST',
      headers: { 'x-folio-client': 'web', 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@folio.local', password: 'folio-dev-password' }),
    });
    const cookie = res.headers.get('set-cookie')!;
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).not.toContain('Secure'); // APP_ORIGIN is http in tests
  });

  it('rejects wrong credentials and unknown users the same way', async () => {
    await adminClient();
    const c = new Client();
    const a = await c.post('/api/auth/login', { email: 'admin@folio.local', password: 'nope' });
    const b = await c.post('/api/auth/login', { email: 'ghost@folio.local', password: 'nope' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.json.error.code).toBe('invalid_credentials');
    expect(b.json.error.code).toBe('invalid_credentials');
  });

  it('needs a session for /api/me and rejects tampered cookies', async () => {
    const c = new Client();
    expect((await c.get('/api/me')).status).toBe(401);
    const { client } = await adminClient();
    c.cookie = client.cookie.slice(0, -3) + 'abc';
    expect((await c.get('/api/me')).status).toBe(401);
  });

  it('logout clears the cookie', async () => {
    const { client } = await newMember();
    const r = await client.post('/api/auth/logout');
    expect(r.status).toBe(204);
    expect(client.cookie).toBe('');
  });

  it('CSRF: state-changing requests need the header or a matching Origin', async () => {
    const { client } = await adminClient();
    const base = { cookie: client.cookie, 'content-type': 'application/json' };
    const body = JSON.stringify({ name: 'Admin' });
    const bare = await rawFetch(APP + '/api/me', { method: 'PATCH', headers: base, body });
    expect(bare.status).toBe(403);
    expect(((await bare.json()) as any).error.code).toBe('csrf');
    const wrong = await rawFetch(APP + '/api/me', {
      method: 'PATCH',
      headers: { ...base, origin: 'https://evil.example' },
      body,
    });
    expect(wrong.status).toBe(403);
    const origin = await rawFetch(APP + '/api/me', {
      method: 'PATCH',
      headers: { ...base, origin: 'http://localhost:5173' },
      body,
    });
    expect(origin.status).toBe(200);
    const header = await rawFetch(APP + '/api/me', {
      method: 'PATCH',
      headers: { ...base, 'x-folio-client': 'web' },
      body,
    });
    expect(header.status).toBe(200);
    // reads need nothing
    expect((await rawFetch(APP + '/api/me', { headers: { cookie: client.cookie } })).status).toBe(
      200,
    );
  });

  it('invites: accept once, then the token is dead; members cannot use admin endpoints', async () => {
    const { client: admin } = await adminClient();
    const inv = await admin.post('/api/admin/invites', {
      email: 'Invitee@Example.com',
      note: 'hi',
    });
    expect(inv.status).toBe(201);
    expect(inv.json.accept_url).toBe(`http://localhost:5173/invite/${inv.json.token}`);
    const c = new Client();
    const bad = await c.post('/api/auth/accept-invite', {
      token: 'nope',
      name: 'X',
      password: 'longenough1',
    });
    expect(bad.json.error.code).toBe('invite_invalid');
    const ok = await c.post('/api/auth/accept-invite', {
      token: inv.json.token,
      name: 'Invitee',
      password: 'longenough1',
    });
    expect(ok.status).toBe(201);
    expect(ok.json.user.email).toBe('invitee@example.com');
    expect(ok.json.user.role).toBe('member');
    expect(
      (
        await new Client().post('/api/auth/accept-invite', {
          token: inv.json.token,
          name: 'Y',
          password: 'longenough1',
        })
      ).status,
    ).toBe(400);
    expect((await c.get('/api/admin/users')).status).toBe(403);
    expect((await c.post('/api/admin/invites', { email: 'a@b.co' })).status).toBe(403);
    expect((await new Client().get('/api/admin/users')).status).toBe(401);
  });

  it('PATCH /api/me and password change (old sessions stop working)', async () => {
    const { client, email } = await newMember();
    const other = new Client();
    await other.post('/api/auth/login', { email, password: 'member-password-1' });
    expect((await client.patch('/api/me', { name: 'Renamed' })).json.user.name).toBe('Renamed');
    const wrong = await client.post('/api/me/password', {
      current_password: 'x',
      new_password: 'another-password',
    });
    expect(wrong.status).toBe(401);
    expect(
      (
        await client.post('/api/me/password', {
          current_password: 'member-password-1',
          new_password: 'another-password',
        })
      ).status,
    ).toBe(204);
    expect((await client.get('/api/me')).status).toBe(200); // the caller got a fresh cookie
    expect((await other.get('/api/me')).status).toBe(401);
    expect(
      (await new Client().post('/api/auth/login', { email, password: 'another-password' })).status,
    ).toBe(200);
  });

  it('admin: list users and invites, revoke an invite, delete a user (not yourself)', async () => {
    const { client: admin, me } = await adminClient();
    const { me: m } = await newMember();
    const inv = await admin.post('/api/admin/invites', { email: 'pending@example.com' });
    const list = await admin.get('/api/admin/users');
    expect(list.json.users.some((u: any) => u.id === m.user.id && u.used_bytes === 0)).toBe(true);
    expect(list.json.invites.some((i: any) => i.id === inv.json.invite.id)).toBe(true);
    expect((await admin.del(`/api/admin/invites/${inv.json.invite.id}`)).status).toBe(204);
    expect((await admin.del(`/api/admin/invites/${inv.json.invite.id}`)).status).toBe(404);
    expect((await admin.del(`/api/admin/users/${me.user.id}`)).status).toBe(400);
    expect((await admin.del(`/api/admin/users/${m.user.id}`)).status).toBe(204);
    expect((await admin.del(`/api/admin/users/${m.user.id}`)).status).toBe(404);
  });
});
