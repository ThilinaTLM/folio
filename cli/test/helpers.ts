import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import type { Ctx } from '../src/context.ts';

const ts = '2026-01-01T00:00:00.000Z';
let n = 0;
const ulid = () => String(++n).padStart(26, '0');
export const newFid = () => `f_${ulid()}`;
export const newDid = () => `d_${ulid()}`;

interface F {
  id: string;
  folder_id: string;
  name: string;
  bytes: Uint8Array;
}
interface D {
  id: string;
  parent_id: string | null;
  name: string;
}

/** A tiny in-memory Folio: enough of the API for the CLI flows. */
export class FakeFolio {
  root: D = { id: newDid(), parent_id: null, name: '' };
  folders = new Map<string, D>([[this.root.id, this.root]]);
  files = new Map<string, F>();
  shares: Record<string, unknown>[] = [];
  rev = 1;
  calls: { method: string; path: string; headers: Headers }[] = [];
  treeFetches = 0;
  scope: 'read' | 'write' = 'write';
  shareToken = 'fols_SECRETSECRETSECRETSECRETSECRET1234';
  sharePermission: 'view' | 'edit' = 'edit';
  shareRootId = this.root.id;
  /** Return `url: null` on reuse hits, like a share made before links were stored. */
  hideUrlOnReuse = false;
  readonly base = 'https://folio.test';
  readonly token = 'folt_ABCDEFGHIJKLMNOPQRSTUV';

  dto(d: D) {
    return {
      id: d.id,
      parent_id: d.parent_id,
      name: d.name,
      description: null,
      color: null,
      icon: null,
      pinned_at: null,
      sort: null,
      created_at: ts,
      updated_at: ts,
    };
  }
  fdto(f: F) {
    return {
      id: f.id,
      folder_id: f.folder_id,
      name: f.name,
      kind: f.name.endsWith('.md') ? 'markdown' : 'file',
      hash: createHash('sha256').update(f.bytes).digest('hex'),
      size: f.bytes.byteLength,
      content_type: 'text/plain',
      description: null,
      pinned_at: null,
      created_at: ts,
      updated_at: ts,
      updated_by_user_id: null,
      updated_by_share_id: null,
    };
  }
  addFolder(parent: string, name: string) {
    const d = { id: newDid(), parent_id: parent, name };
    this.folders.set(d.id, d);
    this.rev++;
    return d;
  }
  addFile(folder: string, name: string, text: string) {
    const f = { id: newFid(), folder_id: folder, name, bytes: new TextEncoder().encode(text) };
    this.files.set(f.id, f);
    this.rev++;
    return f;
  }
  json(body: unknown, status = 200, headers: Record<string, string> = {}) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  }
  err(status: number, code: string, message: string) {
    return this.json({ error: { code, message } }, status);
  }
  inSubtree(id: string, root: string): boolean {
    for (let cur: string | null = id; cur; cur = this.folders.get(cur)?.parent_id ?? null)
      if (cur === root) return true;
    return false;
  }

  fetch = async (input: URL | string | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    const method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    this.calls.push({ method, path: url.pathname + url.search, headers });
    const path = url.pathname;
    const body = init?.body as Uint8Array | string | undefined;
    if (path.startsWith('/api/public/')) return this.pub(method, path, url, body);
    if (headers.get('Authorization') !== `Bearer ${this.token}`)
      return this.err(401, 'unauthorized', 'Sign in');
    if (method !== 'GET' && !headers.get('X-Folio-Client'))
      return this.err(403, 'csrf', 'Missing header');
    if (method !== 'GET' && this.scope === 'read')
      return this.err(403, 'forbidden', 'Read-only token');
    if (path === '/api/me')
      return this.json({
        user: {
          id: 'u_' + '0'.repeat(25) + '1',
          email: 'a@b.c',
          name: 'Ann',
          role: 'member',
          root_folder_id: this.root.id,
          created_at: ts,
        },
        limits: { max_file_bytes: 1000, max_bundle_bytes: 5000, max_zip_upload_bytes: 5000 },
        token: {
          id: 'k_' + '0'.repeat(25) + '1',
          name: 'laptop',
          scope: this.scope,
          expires_at: null,
        },
      });
    if (path === '/api/tree' && method === 'GET') {
      this.treeFetches++;
      if (headers.get('If-None-Match') === `"${this.rev}"`)
        return new Response(null, { status: 304, headers: { ETag: `"${this.rev}"` } });
      return this.json(
        {
          rev: this.rev,
          folders: [...this.folders.values()].map((d) => this.dto(d)),
          files: [...this.files.values()].map((f) => this.fdto(f)),
          shares: [],
        },
        200,
        { ETag: `"${this.rev}"` },
      );
    }
    if (path === '/api/folders' && method === 'POST') {
      const b = JSON.parse(body as string);
      return this.json(this.dto(this.addFolder(b.parent_id, b.name)), 201);
    }
    if (path === '/api/files' && method === 'POST') {
      const f = this.addFile(url.searchParams.get('folder_id')!, url.searchParams.get('name')!, '');
      f.bytes = body as Uint8Array<ArrayBuffer>;
      return this.json(this.fdto(f), 201);
    }
    let m = /^\/api\/files\/(f_\w+)\/content$/.exec(path);
    if (m) {
      const f = this.files.get(m[1]!);
      if (!f) return this.err(404, 'not_found', 'File not found');
      if (method === 'GET') return new Response(f.bytes);
      const same = Buffer.compare(Buffer.from(f.bytes), Buffer.from(body as Uint8Array)) === 0;
      f.bytes = body as Uint8Array<ArrayBuffer>;
      if (!same) this.rev++;
      return this.json({ file: this.fdto(f), unchanged: same });
    }
    m = /^\/api\/files\/(f_\w+)$/.exec(path);
    if (m && method === 'DELETE') {
      this.files.delete(m[1]!);
      this.rev++;
      return new Response(null, { status: 204 });
    }
    if (path === '/api/shares' && method === 'POST') {
      const b = JSON.parse(body as string);
      const existing = this.shares.find(
        (s) => s.target_id === b.target_id && s.permission === b.permission,
      );
      if (b.reuse && existing) {
        const url = this.hideUrlOnReuse ? null : `${this.base}/s/${this.shareToken}`;
        return this.json({
          share: { ...existing, url },
          token: url ? this.shareToken : null,
          reused: true,
        });
      }
      const share = {
        id: 's_' + String(this.shares.length + 1).padStart(26, '0'),
        target_type: 'file',
        target_id: b.target_id,
        permission: b.permission,
        label: b.label ?? null,
        expires_at: b.expires_at ?? null,
        token_prefix: 'fols_SECR',
        revoked_at: null,
        created_at: ts,
        url: `${this.base}/s/${this.shareToken}`,
      };
      this.shares.push(share);
      return this.json({ share, token: this.shareToken, reused: false }, 201);
    }
    return this.err(404, 'not_found', `No route ${method} ${path}`);
  };

  pub(method: string, path: string, url: URL, body: Uint8Array | string | undefined): Response {
    const [, , , token, ...rest] = path.split('/');
    if (token !== this.shareToken) return this.err(404, 'not_found', 'Not found');
    const tail = '/' + rest.join('/');
    const root = this.folders.get(this.shareRootId)!;
    if (tail === '/' && method === 'GET') {
      const sub = [...this.folders.values()].filter(
        (d) => d.id !== root.id && this.inSubtree(d.id, root.id),
      );
      const files = [...this.files.values()].filter((f) => this.inSubtree(f.folder_id, root.id));
      return this.json({
        share: {
          permission: this.sharePermission,
          target_type: 'folder',
          expires_at: null,
          label: null,
        },
        target: { type: 'folder', ...this.dto({ ...root, parent_id: null }) },
        tree: { folders: sub.map((d) => this.dto(d)), files: files.map((f) => this.fdto(f)) },
      });
    }
    let m = /^\/files\/(f_\w+)\/content$/.exec(tail);
    if (m && method === 'GET') return new Response(this.files.get(m[1]!)?.bytes ?? null);
    if (this.sharePermission !== 'edit')
      return this.err(403, 'forbidden', 'This link is view-only');
    if (tail === '/files' && method === 'POST') {
      const f = this.addFile(url.searchParams.get('folder_id')!, url.searchParams.get('name')!, '');
      f.bytes = body as Uint8Array<ArrayBuffer>;
      return this.json(this.fdto(f), 201);
    }
    m = /^\/files\/(f_\w+)\/content$/.exec(tail);
    if (m && method === 'PUT') {
      const f = this.files.get(m[1]!)!;
      f.bytes = body as Uint8Array<ArrayBuffer>;
      return this.json({ file: this.fdto(f), unchanged: false });
    }
    return this.err(404, 'not_found', 'Not found');
  }
}

export interface Harness {
  ctx: Ctx;
  out: string[];
  errs: string[];
  bytes: Uint8Array[];
  dir: string;
}

export function harness(
  fake: FakeFolio | null,
  env: Record<string, string> = {},
  stdin = '',
): Harness {
  const dir = mkdtempSync(join(tmpdir(), 'folio-cli-test-'));
  const h: Harness = { out: [], errs: [], bytes: [], dir } as unknown as Harness;
  h.ctx = {
    argv0: 'folio',
    env: {
      XDG_CONFIG_HOME: join(dir, 'config'),
      XDG_CACHE_HOME: join(dir, 'cache'),
      ...(fake ? { FOLIO_URL: fake.base, FOLIO_TOKEN: fake.token } : {}),
      ...env,
    },
    cwd: dir,
    fetch: (fake?.fetch ?? (async () => new Response('no fetch', { status: 500 }))) as typeof fetch,
    stdout: (s) => void h.out.push(s),
    stderr: (s) => void h.errs.push(s),
    stdoutBytes: (b) => void h.bytes.push(b),
    stdinIsTTY: false,
    readStdin: async () => stdin,
    prompt: async () => '',
    platform: 'linux',
    arch: 'x64',
    json: false,
    secrets: [],
  };
  return h;
}
