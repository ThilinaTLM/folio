import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { newId } from '@folio/shared';
import worker from '../src/index.ts';

export const APP = 'http://localhost:8787';
export const USERCONTENT = 'http://127.0.0.1:8787';
export const E = env as unknown as import('../src/env.ts').Bindings;

export interface Res {
  status: number;
  headers: Headers;
  text: string;
  json: any;
  bytes: Uint8Array;
}

export async function rawFetch(
  url: string,
  init: RequestInit = {},
  envOverride?: Partial<import('../src/env.ts').Bindings>,
): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(
    new Request(url, init) as never,
    { ...E, ...envOverride } as never,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res as unknown as Response;
}

export class Client {
  cookie = '';
  /** Bearer token (`folt_…`) sent as `Authorization`. */
  bearer?: string;
  /** Worker env overrides for this client's requests. */
  env?: Partial<import('../src/env.ts').Bindings>;
  constructor(public csrf = true) {}

  async req(
    method: string,
    path: string,
    o: {
      json?: unknown;
      body?: BodyInit;
      headers?: Record<string, string>;
      base?: string;
      noCsrf?: boolean;
    } = {},
  ): Promise<Res> {
    const headers: Record<string, string> = { ...o.headers };
    if (this.cookie) headers.cookie = this.cookie;
    if (this.bearer) headers.authorization = `Bearer ${this.bearer}`;
    if (this.csrf && !o.noCsrf) headers['x-folio-client'] = 'web';
    let body = o.body;
    if (o.json !== undefined) {
      body = JSON.stringify(o.json);
      headers['content-type'] = 'application/json';
    }
    const res = await rawFetch((o.base ?? APP) + path, { method, headers, body }, this.env);
    const set = res.headers.get('set-cookie');
    if (set) {
      const [kv] = set.split(';');
      this.cookie = kv!.endsWith('=') ? '' : kv!;
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    const text = new TextDecoder().decode(bytes);
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      json = undefined;
    }
    return { status: res.status, headers: res.headers, text, json, bytes };
  }
  get = (p: string, o?: Parameters<Client['req']>[2]) => this.req('GET', p, o);
  post = (p: string, json?: unknown, o?: Parameters<Client['req']>[2]) =>
    this.req('POST', p, { json, ...o });
  patch = (p: string, json?: unknown) => this.req('PATCH', p, { json });
  put = (p: string, body?: BodyInit, o?: Parameters<Client['req']>[2]) =>
    this.req('PUT', p, { body, ...o });
  del = (p: string) => this.req('DELETE', p);

  // ---- conveniences
  async folder(parent: string, name: string, extra: object = {}) {
    const r = await this.post('/api/folders', { parent_id: parent, name, ...extra });
    if (r.status !== 201) throw new Error(`folder ${name}: ${r.status} ${r.text}`);
    return r.json as { id: string };
  }
  async file(folder: string, name: string, content: string | Uint8Array = 'hello', q = '') {
    const r = await this.req(
      'POST',
      `/api/files?folder_id=${folder}&name=${encodeURIComponent(name)}${q}`,
      { body: content as BodyInit },
    );
    if (r.status !== 201) throw new Error(`file ${name}: ${r.status} ${r.text}`);
    return r.json as { id: string; hash: string };
  }
  async tree() {
    return (await this.get('/api/tree')).json as {
      rev: number;
      folders: { id: string; parent_id: string | null; name: string }[];
      files: { id: string; name: string; folder_id: string }[];
      shares: { id: string; target_id: string }[];
    };
  }
}

let admin: Client | undefined;
let adminMe: any;
export async function adminClient(): Promise<{ client: Client; me: any }> {
  if (!admin) {
    admin = new Client();
    const r = await admin.post('/api/auth/login', {
      email: 'admin@folio.local',
      password: 'folio-dev-password',
    });
    if (r.status !== 200) throw new Error(`bootstrap login failed: ${r.status} ${r.text}`);
    adminMe = r.json;
  }
  return { client: admin, me: adminMe };
}

/** A fresh member with its own tree. */
export async function newMember(): Promise<{ client: Client; me: any; email: string }> {
  const { client: a } = await adminClient();
  const email = `u${newId('u').slice(2).toLowerCase()}@example.com`;
  const inv = await a.post('/api/admin/invites', { email });
  if (inv.status !== 201) throw new Error(inv.text);
  const c = new Client();
  const r = await c.post('/api/auth/accept-invite', {
    token: inv.json.token,
    name: 'Member',
    password: 'member-password-1',
  });
  if (r.status !== 201) throw new Error(r.text);
  return { client: c, me: r.json, email };
}

export const rootOf = (me: any): string => me.user.root_folder_id;
