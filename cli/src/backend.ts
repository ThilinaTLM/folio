import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  ContentSaveResponseSchema,
  DEFAULT_LIMITS,
  FileDtoSchema,
  FolderDtoSchema,
  MeResponseSchema,
  PublicShareResponseSchema,
  TreeResponseSchema,
  kindOf,
  type FileDto,
  type FolderDto,
  type Limits,
  type MeResponse,
  type TreeResponse,
} from '@folio/shared';
import { ApiClient } from './client.ts';
import { loadConfig, normalizeUrl, readStored } from './config.ts';
import { cacheDir, type Ctx } from './context.ts';
import { CliError, EXIT, usage } from './errors.ts';
import { TreeIndex, type Item } from './index-tree.ts';
import { parseShareRef } from './share-ref.ts';

/** What `ls`, `cat`, `pull`, `push`, `mkdir` and `rm` need, for the owner or for a share-link guest. */
export interface Backend {
  readonly mode: 'owner' | 'guest';
  readonly index: TreeIndex;
  /** Guest only: `view` links refuse writes. */
  readonly permission?: 'view' | 'edit';
  /** Guest only: the shared item is a single file. */
  readonly singleFile?: boolean;
  resolve(ref: string): Item | null;
  limits(): Promise<Limits>;
  read(file: FileDto): Promise<Uint8Array>;
  create(folder: FolderDto, name: string, bytes: Uint8Array): Promise<FileDto>;
  replace(file: FileDto, bytes: Uint8Array): Promise<{ file: FileDto; unchanged: boolean }>;
  mkdir(parent: FolderDto, name: string): Promise<FolderDto>;
  trash(item: Item): Promise<void>;
  assertWritable(): void;
}

export const sha256 = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');

const treeCachePath = (ctx: Ctx, url: string, token: string) =>
  join(cacheDir(ctx.env, ctx.platform), `tree-${sha256(`${url}\n${token}`).slice(0, 16)}.json`);

export class OwnerBackend implements Backend {
  readonly mode = 'owner' as const;
  private me?: MeResponse;
  constructor(
    readonly client: ApiClient,
    readonly index: TreeIndex,
    readonly tree: TreeResponse,
  ) {}

  static async open(ctx: Ctx): Promise<OwnerBackend> {
    const cfg = await loadConfig(ctx);
    const client = new ApiClient(cfg.url, ctx.fetch, cfg.token);
    const cachePath = treeCachePath(ctx, cfg.url, cfg.token);
    let cached: { etag: string; tree: TreeResponse } | undefined;
    try {
      const raw = JSON.parse(await readFile(cachePath, 'utf8')) as {
        etag?: string;
        tree?: unknown;
      };
      const parsed = TreeResponseSchema.safeParse(raw.tree);
      if (typeof raw.etag === 'string' && parsed.success)
        cached = { etag: raw.etag, tree: parsed.data };
    } catch {
      /* no cache */
    }
    const res = await client.request('GET', '/api/tree', {
      headers: cached ? { 'If-None-Match': cached.etag } : {},
      allow: [304],
    });
    let tree: TreeResponse;
    if (res.status === 304 && cached) tree = cached.tree;
    else {
      const parsed = TreeResponseSchema.safeParse(await res.json().catch(() => undefined));
      if (!parsed.success)
        throw new CliError(
          EXIT.server,
          'bad_response',
          'Unexpected /api/tree response (server may be older than this CLI)',
        );
      tree = parsed.data;
      const etag = res.headers.get('ETag') ?? `"${tree.rev}"`;
      try {
        await mkdir(dirname(cachePath), { recursive: true });
        await writeFile(cachePath, JSON.stringify({ etag, tree }), { mode: 0o600 });
      } catch {
        /* the cache is optional */
      }
    }
    const root = tree.folders.find((f) => f.parent_id === null);
    if (!root) throw new CliError(EXIT.server, 'bad_response', 'The tree has no root folder');
    return new OwnerBackend(client, new TreeIndex(root.id, tree.folders, tree.files), tree);
  }

  resolve(ref: string) {
    return this.index.resolve(ref);
  }
  assertWritable() {}
  async getMe(): Promise<MeResponse> {
    return (this.me ??= await this.client.json(MeResponseSchema, 'GET', '/api/me'));
  }
  async limits() {
    return (await this.getMe()).limits;
  }
  read(file: FileDto) {
    return this.client.bytes('GET', `/api/files/${file.id}/content`);
  }
  async create(folder: FolderDto, name: string, bytes: Uint8Array) {
    const file = await this.client.json(FileDtoSchema, 'POST', '/api/files', {
      query: { folder_id: folder.id, name },
      body: bytes,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
    this.index.addFile(file);
    return file;
  }
  async replace(file: FileDto, bytes: Uint8Array) {
    const res = await this.client.json(
      ContentSaveResponseSchema,
      'PUT',
      `/api/files/${file.id}/content`,
      {
        body: bytes,
        headers: { 'Content-Type': 'application/octet-stream' },
      },
    );
    this.index.addFile(res.file);
    return res;
  }
  async mkdir(parent: FolderDto, name: string) {
    const f = await this.client.json(FolderDtoSchema, 'POST', '/api/folders', {
      json: { parent_id: parent.id, name },
    });
    this.index.addFolder(f);
    return f;
  }
  async trash(item: Item) {
    if (item.type === 'file') {
      await this.client.none('DELETE', `/api/files/${item.file.id}`);
      this.index.removeFile(item.file.id);
    } else {
      await this.client.none('DELETE', `/api/folders/${item.folder.id}`);
      this.index.removeFolder(item.folder.id);
    }
  }
}

export class GuestBackend implements Backend {
  readonly mode = 'guest' as const;
  constructor(
    private readonly client: ApiClient,
    private readonly token: string,
    readonly index: TreeIndex,
    readonly permission: 'view' | 'edit',
    readonly singleFile: boolean,
  ) {}

  /** Opens a share from a link or token; registers the token for redaction. */
  static async open(ctx: Ctx, shareArg: string): Promise<GuestBackend> {
    const ref = parseShareRef(shareArg);
    ctx.secrets.push(ref.token);
    const base = ref.baseUrl ?? ctx.env.FOLIO_URL ?? (await readStored(ctx)).url;
    if (!base)
      throw usage('A bare share token needs the server URL: pass the full link, or set FOLIO_URL');
    // No Authorization header: guests never send the account token.
    const client = new ApiClient(normalizeUrl(base), ctx.fetch, undefined, ctx.secrets);
    const data = await client.json(PublicShareResponseSchema, 'GET', `/api/public/${ref.token}`);
    const target = data.target;
    if (target.type === 'folder') {
      const { type: _t, ...root } = target;
      const index = new TreeIndex(
        root.id,
        [root, ...(data.tree?.folders ?? [])],
        data.tree?.files ?? [],
      );
      return new GuestBackend(client, ref.token, index, data.share.permission, false);
    }
    const { type: _t, ...file } = target;
    const rootId = 'd_' + '0'.repeat(26);
    const now = file.updated_at;
    const root: FolderDto = {
      id: rootId as FolderDto['id'],
      parent_id: null,
      name: '',
      description: null,
      color: null,
      icon: null,
      pinned_at: null,
      sort: null,
      created_at: now,
      updated_at: now,
    };
    const index = new TreeIndex(rootId, [root], [{ ...file, folder_id: root.id }]);
    return new GuestBackend(client, ref.token, index, data.share.permission, true);
  }

  resolve(ref: string) {
    const hit = this.index.resolve(ref);
    // A single-file share has no folder to name: `/` means the file.
    if (this.singleFile && hit?.type === 'folder' && hit.folder.id === this.index.rootId) {
      const file = this.index.allFiles()[0]!;
      return { type: 'file' as const, file, path: '/' + file.name };
    }
    return hit;
  }
  assertWritable() {
    if (this.permission !== 'edit')
      throw new CliError(
        EXIT.auth,
        'forbidden',
        'This share link is view-only: writing needs an edit link',
      );
  }
  async limits() {
    return DEFAULT_LIMITS;
  }
  private p(path: string) {
    return `/api/public/${this.token}${path}`;
  }
  read(file: FileDto) {
    return this.client.bytes('GET', this.p(`/files/${file.id}/content`));
  }
  async create(folder: FolderDto, name: string, bytes: Uint8Array) {
    this.assertWritable();
    if (this.singleFile)
      throw new CliError(
        EXIT.auth,
        'forbidden',
        'This link shares a single file: it cannot hold new files',
      );
    const file = await this.client.json(FileDtoSchema, 'POST', this.p('/files'), {
      query: { folder_id: folder.id, name, kind: undefined },
      body: bytes,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
    this.index.addFile(file);
    return file;
  }
  async replace(file: FileDto, bytes: Uint8Array) {
    this.assertWritable();
    const res = await this.client.json(
      ContentSaveResponseSchema,
      'PUT',
      this.p(`/files/${file.id}/content`),
      {
        body: bytes,
        headers: { 'Content-Type': 'application/octet-stream' },
      },
    );
    this.index.addFile(res.file);
    return res;
  }
  async mkdir(parent: FolderDto, name: string) {
    this.assertWritable();
    if (this.singleFile)
      throw new CliError(EXIT.auth, 'forbidden', 'This link shares a single file');
    const f = await this.client.json(FolderDtoSchema, 'POST', this.p('/folders'), {
      json: { parent_id: parent.id, name },
    });
    this.index.addFolder(f);
    return f;
  }
  async trash(item: Item) {
    this.assertWritable();
    if (this.singleFile)
      throw new CliError(EXIT.auth, 'forbidden', 'This link shares a single file');
    if (item.type === 'file') {
      await this.client.none('DELETE', this.p(`/files/${item.file.id}`));
      this.index.removeFile(item.file.id);
    } else {
      if (item.folder.id === this.index.rootId)
        throw new CliError(EXIT.auth, 'forbidden', 'The shared folder itself cannot be deleted');
      await this.client.none('DELETE', this.p(`/folders/${item.folder.id}`));
      this.index.removeFolder(item.folder.id);
    }
  }
}

/** Kind of the destination name (for validation). */
export const kindForName = kindOf;

/** The guest reference given by `--share`/`FOLIO_SHARE`, if any. */
export function guestRef(opt: string | undefined, ctx: Ctx): string | undefined {
  return opt || ctx.env.FOLIO_SHARE || undefined;
}

export async function openBackend(ctx: Ctx, share: string | undefined): Promise<Backend> {
  const ref = guestRef(share, ctx);
  return ref ? GuestBackend.open(ctx, ref) : OwnerBackend.open(ctx);
}
