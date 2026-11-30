/**
 * The same tree model for a public share (`/s/<token>`): built from `GET /api/public/:token`, in memory only
 * (no IndexedDB). Edit links save content and create or delete through the public endpoints; view links are read-only.
 */
import { toast } from '@ui-sdk/svelte/toast';
import type { FileDto, FolderDto } from '@folio/shared';
import { newId, kindOf, defaultContentType, templateFor } from '@folio/shared';
import { ApiError, errorTitle, request, upload } from './api.ts';
import { remember } from './content.ts';
import { Engine, type Reply } from './engine.ts';
import { fetchPublic, rawUrl, saveContent, type PublicShare } from './endpoints.ts';
import { fileFromDto, folderFromDto } from './map.ts';
import { rawUrls } from './rawurl.ts';
import { TreeReader } from './reader.svelte.ts';
import type { Op, Tree } from './tree.ts';
import type { FileItem, Folder, Id, Item, Result, SharePermission } from './types.ts';

export interface PublicInfo {
  permission: SharePermission;
  targetType: 'file' | 'folder';
  expiresAt?: string;
  label?: string;
}

const enc = encodeURIComponent;

export class PublicModel extends TreeReader {
  token: string;
  info = $state<PublicInfo | null>(null);
  targetId = $state<Id>('');
  /** `loading` until the first reply; `missing` for every kind of failure (unknown, expired, revoked, trashed). */
  state = $state<'loading' | 'ready' | 'missing' | 'error'>('loading');
  #version = $state(0);
  #engine: Engine;

  constructor(token: string) {
    super();
    this.token = token;
    const base = `/api/public/${enc(token)}`;
    this.#engine = new Engine({
      send: (op) => this.#send(op, base),
      fetchTree: async () => this.#snapshot(await fetchPublic(token)),
      limits: () => null,
      onError: (e) => {
        const err = e instanceof ApiError ? e : new ApiError('unknown', String(e));
        toast.error(errorTitle(err), { description: err.message });
      },
      onChange: () => this.#version++,
    });
  }

  #snapshot(p: PublicShare) {
    this.info = {
      permission: p.permission,
      targetType: p.targetType,
      expiresAt: p.expiresAt,
      label: p.label,
    };
    this.targetId = p.targetId;
    return { rev: 0, tree: p.tree };
  }

  async load() {
    this.state = 'loading';
    try {
      this.#engine.setSnapshot(this.#snapshot(await fetchPublic(this.token)));
      this.state = 'ready';
    } catch (e) {
      // Offline or a server error is not "this link is gone": the page offers a retry.
      this.state =
        e instanceof ApiError && (e.code === 'network' || e.status >= 500) ? 'error' : 'missing';
    }
  }

  readonly #tree = $derived.by<Tree | null>(() => {
    void this.#version;
    return this.#engine.view();
  });
  get tree() {
    return this.#tree;
  }
  get editable() {
    return this.info?.permission === 'edit';
  }
  /** The shared file or folder. */
  get target(): Item | undefined {
    return this.item(this.targetId);
  }
  revalidate = () => this.#engine.revalidate();
  whenIdle = () => this.#engine.whenIdle();

  async #send(op: Op, base: string): Promise<Reply> {
    switch (op.type) {
      case 'createFolder': {
        const r = await request<FolderDto>(`${base}/folders`, {
          method: 'POST',
          anonymous: true,
          json: { id: op.id, parent_id: op.parentId, name: op.name },
        });
        return { rev: null, effect: { upsert: [folderFromDto(r.data)] } };
      }
      case 'createFile': {
        const body = typeof op.content === 'string' ? new Blob([op.content]) : op.content;
        const r = await upload<FileDto>(`${base}/files`, body, {
          method: 'POST',
          anonymous: true,
          query: { id: op.id, folder_id: op.folderId, name: op.name },
          headers: { 'Content-Type': op.contentType },
        });
        return { rev: null, effect: { upsert: [fileFromDto(r.data)] } };
      }
      case 'trash': {
        await request(`${base}/${op.id.startsWith('d_') ? 'folders' : 'files'}/${op.id}`, {
          method: 'DELETE',
          anonymous: true,
        });
        return { rev: null, effect: { remove: [op.id] } };
      }
      default:
        throw new ApiError('forbidden', 'This link cannot do that');
    }
  }

  createFolder(parentId: Id, name: string): Result<Folder> {
    const id = newId('d');
    const r = this.#engine.enqueue({ type: 'createFolder', id, parentId, name: name.trim() });
    return r.ok
      ? { ok: true, value: this.folder(id)! }
      : { ok: false, error: r.error.message, code: r.error.code };
  }
  createFromTemplate(folderId: Id, name: string): Result<FileItem> {
    const kind = kindOf(name.trim());
    const id = newId('f');
    const content = templateFor(kind);
    const r = this.#engine.enqueue({
      type: 'createFile',
      id,
      folderId,
      name: name.trim(),
      kind,
      contentType: defaultContentType(kind, name),
      size: new TextEncoder().encode(content).length,
      content,
    });
    return r.ok
      ? { ok: true, value: this.file(id)! }
      : { ok: false, error: r.error.message, code: r.error.code };
  }
  /** Uploads a picked file into a folder of an edit share. */
  upload(folderId: Id, file: File): Result<FileItem> {
    const kind = kindOf(file.name);
    const id = newId('f');
    const r = this.#engine.enqueue({
      type: 'createFile',
      id,
      folderId,
      name: this.uniqueName(folderId, file.name),
      kind,
      contentType: file.type || defaultContentType(kind, file.name),
      size: file.size,
      content: file,
    });
    return r.ok
      ? { ok: true, value: this.file(id)! }
      : { ok: false, error: r.error.message, code: r.error.code };
  }
  /** Deletes move to the owner's trash. */
  remove(item: Item): Result {
    const r = this.#engine.enqueue({ type: 'trash', id: item.id });
    return r.ok
      ? { ok: true, value: undefined }
      : { ok: false, error: r.error.message, code: r.error.code };
  }

  async saveContent(
    file: FileItem,
    body: string | Blob,
    onProgress?: (l: number, t: number) => void,
  ): Promise<FileItem> {
    const blob = typeof body === 'string' ? new Blob([body]) : body;
    return this.#engine.task<FileItem>(async () => {
      const r = await saveContent(
        `/api/public/${enc(this.token)}/files/${file.id}`,
        blob,
        file.contentType || 'application/octet-stream',
        { onProgress, anonymous: true },
      );
      remember(file.id, r.file.hash, blob);
      return { rev: null, effect: { upsert: [r.file] }, value: r.file };
    });
  }

  /** Source for `loadBlob` / `useText`. */
  source = (id: Id) => ({ base: `/api/public/${enc(this.token)}/files/${id}`, anonymous: true });
  rawUrl = (fileId: Id, fresh = false) => {
    const base = `/api/public/${enc(this.token)}/files/${fileId}`;
    const hash = this.file(fileId)?.hash;
    if (!hash) return rawUrl(base, true);
    return rawUrls.get(`${base}@${hash}`, () => rawUrl(base, true), fresh);
  };
  downloadUrl = (fileId: Id) => `/api/public/${enc(this.token)}/files/${fileId}/content`;
}
