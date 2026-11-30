/**
 * The signed-in user's store: the client cache from docs/architecture/client-cache.md.
 *
 *   server snapshot (GET /api/tree, ETag = rev)  +  pending ops (FIFO)  =  the view components read
 *
 * Reads come from `TreeReader` (no requests). Writes are optimistic ops handed to the `Engine` (engine.ts);
 * content saves, uploads, shares, auth and admin are not optimistic but use the same ordered queue.
 */
import { inShowcase } from '#lib/showcase.ts';
import { goto } from '$app/navigation';
import { toast } from '@ui-sdk/svelte/toast';
import {
  newId,
  kindOf,
  defaultContentType,
  templateFor,
  type FileId,
  type FolderId,
} from '@folio/shared';
import { ApiError, errorTitle, onUnauthorized } from './api.ts';
import { rawUrls, type SignedUrl } from './rawurl.ts';
import { clearContentCache, loadBlob, remember, PREFETCH_BYTES, blobs } from './content.ts';
import { Engine, type Reply } from './engine.ts';
import * as ep from './endpoints.ts';
import { clearCache, readCache, writeCache } from './idb.ts';
import { TreeReader } from './reader.svelte.ts';
import { send } from './transport.ts';
import { subtreeOf, type FolderMetaPatch, type Tree } from './tree.ts';
import type {
  FileItem,
  Folder,
  FolderColor,
  Id,
  Item,
  Limits,
  Result,
  Share,
  SharePermission,
  TrashEntry,
  User,
} from './types.ts';

const ok = <T>(value: T, done?: Promise<boolean>): Result<T> => ({ ok: true, value, done });
/** True when every write was confirmed. */
const allDone = (ds: Promise<boolean>[]) => Promise.all(ds).then((r) => r.every(Boolean));
const fail = (e: ApiError): Result<never> => ({ ok: false, error: e.message, code: e.code });

/** What `trash()` returns, so the caller can undo it. */
export interface TrashedBatch {
  /** The trashed items with their subtrees (one entry per trash request). */
  entries: { id: Id; items: Item[] }[];
  /** Settles when the server answered every request: true if all were confirmed. */
  done: Promise<boolean>;
}

export type Status = 'booting' | 'ready' | 'signed-out';

/** How long the pointer rests on a node before its content is prefetched. */
export const HOVER_PREFETCH_MS = 150;

class FolioStore extends TreeReader {
  me = $state.raw<User | null>(null);
  limits = $state.raw<Limits | null>(null);
  status = $state<Status>('booting');
  /** Pending ops + tasks (reactive), for the "saving…" hints and the unload warning. */
  busy = $state(false);
  /** The last revalidation could not reach the server: the view is the saved copy. */
  offline = $state(false);

  #version = $state(0);
  #engine: Engine;
  #started = false;
  #booting: Promise<void> | null = null;

  constructor() {
    super();
    this.#engine = new Engine({
      send,
      fetchTree: (known) => ep.fetchTree(known, this.me?.rootFolderId ?? ''),
      limits: () => this.limits,
      onError: (e) => {
        const err = e instanceof ApiError ? e : new ApiError('unknown', String(e));
        toast.error(errorTitle(err), { description: err.message });
      },
      onChange: () => {
        this.#version++;
        this.busy = this.#engine.busy;
      },
      onSync: (ok) => (this.offline = !ok),
      persist: (s) => this.me && this.limits && writeCache(this.me, this.limits, s),
    });
  }

  // ---- the view -----------------------------------------------------------------------------

  readonly #tree = $derived.by<Tree | null>(() => {
    void this.#version;
    return this.#engine.view();
  });
  get tree(): Tree | null {
    return this.#tree;
  }
  get rev(): number | null {
    void this.#version;
    return this.#engine.snapshot?.rev ?? null;
  }
  get pendingCount(): number {
    void this.#version;
    return this.#engine.pending.length;
  }
  whenIdle = () => this.#engine.whenIdle();
  /** Run `fn` after everything queued before it (not optimistic). */
  task = <T>(run: () => Promise<Reply & { value?: T }>) => this.#engine.task(run);

  // ---- session ------------------------------------------------------------------------------

  /** Called by the app layout: paints from IndexedDB at once, then revalidates. Signed-out users go to /login. */
  boot(): Promise<void> {
    this.#listen();
    if (this.status === 'ready') return Promise.resolve();
    return (this.#booting ??= this.#load().finally(() => (this.#booting = null)));
  }

  #listen() {
    if (this.#started) return;
    this.#started = true;
    onUnauthorized(() => void this.#expire());
    window.addEventListener('beforeunload', (e) => {
      if (this.#engine.busy) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    window.addEventListener('online', () => this.status === 'ready' && this.revalidate());
    window.addEventListener('offline', () => (this.offline = true));
    document.addEventListener(
      'visibilitychange',
      () => document.visibilityState === 'visible' && this.status === 'ready' && this.revalidate(),
    );
    setInterval(
      () => document.visibilityState === 'visible' && this.status === 'ready' && this.revalidate(),
      60_000,
    );
  }

  async #load() {
    this.status = 'booting';
    const cached = await readCache();
    if (cached) {
      this.me = cached.user;
      this.limits = cached.limits;
      this.#engine.setSnapshot(cached.snapshot);
      this.status = 'ready';
    }
    let me: ep.Me | null;
    try {
      me = await ep.getMe();
    } catch (e) {
      if (cached) {
        this.offline = true; // keep the cached view
        return;
      }
      toast.error('Cannot reach the server');
      throw e;
    }
    if (!me) return void (await this.#expire());
    if (cached && cached.user.id !== me.user.id) await this.#reset();
    this.me = me.user;
    this.limits = me.limits;
    if (!this.#engine.snapshot) {
      const snap = await ep.fetchTree(null, me.user.rootFolderId);
      if (snap !== 'unchanged') {
        this.#engine.setSnapshot(snap);
        writeCache(me.user, me.limits, snap);
      }
    } else {
      await this.revalidate();
    }
    this.status = 'ready';
  }

  async #reset() {
    this.#engine.clear();
    clearContentCache();
    rawUrls.clear();
    this.me = null;
    this.limits = null;
    await clearCache();
    // Open windows belong to the user who opened them (a showcase frame never saved any)
    if (!inShowcase) localStorage.removeItem('folio-windows');
  }

  /** A 401 (or no session at boot): forget everything and go to the login page. */
  async #expire() {
    if (this.status === 'signed-out' && !this.me) return;
    await this.#reset();
    this.status = 'signed-out';
    const here = location.pathname;
    if (!/^\/(login|invite|s\/|design)/.test(here)) {
      const next =
        here !== '/' && here !== '/files'
          ? `?next=${encodeURIComponent(here + location.search)}`
          : '';
      await goto('/login' + next, { replace: true });
    }
  }

  async login(email: string, password: string) {
    const me = await ep.login(email, password);
    await this.#enter(me);
  }
  async acceptInvite(token: string, name: string, password: string) {
    await this.#enter(await ep.acceptInvite(token, name, password));
  }
  async #enter(me: ep.Me) {
    if (this.me && this.me.id !== me.user.id) await this.#reset();
    this.me = me.user;
    this.limits = me.limits;
    const snap = await ep.fetchTree(null, me.user.rootFolderId);
    if (snap !== 'unchanged') {
      this.#engine.setSnapshot(snap);
      writeCache(me.user, me.limits, snap);
    }
    this.status = 'ready';
  }
  async logout() {
    try {
      await ep.logout();
    } catch {
      /* clear locally anyway */
    }
    await this.#reset();
    this.status = 'signed-out';
    await goto('/login', { replace: true });
  }
  setMe(user: User) {
    this.me = user;
  }

  revalidate = () => this.#engine.revalidate();

  // ---- who / what ---------------------------------------------------------------------------

  /** Display name of whoever last changed an item: you, or an edit share link. */
  actorName(id: Id | undefined): string {
    if (!id) return 'someone';
    if (id === this.me?.id) return this.me.name;
    return id.startsWith('s_') ? 'a share link' : 'someone';
  }
  user(id: Id | undefined): User | undefined {
    return id && id === this.me?.id ? this.me : undefined;
  }

  // ---- create / edit (optimistic) ----------------------------------------------------------

  createFolder(input: {
    parentId: Id;
    name: string;
    color?: FolderColor;
    icon?: string;
    description?: string;
  }): Result<Folder> {
    const id = newId('d');
    const r = this.#engine.enqueue({
      type: 'createFolder',
      id,
      parentId: input.parentId,
      name: input.name.trim(),
      color: input.color,
      icon: input.icon || undefined,
      description: input.description?.trim() || undefined,
    });
    return r.ok ? ok(this.folder(id)!, r.done) : fail(r.error);
  }

  /** `/a/b/c` from the root (or `from`): makes the missing folders and returns the last one. */
  ensureFolders(path: string, from: Id = this.rootId): Result<Folder> {
    let cur = this.folder(from)!;
    for (const part of path.split('/').filter(Boolean)) {
      const next = this.children(cur.id).find((c) => c.name === part);
      if (next?.type === 'folder') cur = next;
      else if (next)
        return fail(
          new ApiError('name_conflict', `"${part}" is a file, not a folder`, { local: true }),
        );
      else {
        const r = this.createFolder({ parentId: cur.id, name: part });
        if (!r.ok) return r;
        cur = r.value;
      }
    }
    return ok(cur);
  }

  /** A new file with given content (a template, an upload of known content...). */
  createFile(input: {
    folderId: Id;
    name: string;
    content?: string | Blob;
    size?: number;
  }): Result<FileItem> {
    const name = input.name.trim();
    const kind = kindOf(name);
    const content = input.content ?? '';
    const size =
      typeof content === 'string' ? new TextEncoder().encode(content).length : content.size;
    const id = newId('f');
    const r = this.#engine.enqueue({
      type: 'createFile',
      id,
      folderId: input.folderId,
      name,
      kind,
      contentType: defaultContentType(kind, name),
      size: input.size ?? size,
      content,
    });
    return r.ok ? ok(this.file(id)!, r.done) : fail(r.error);
  }
  /** A new file from the kind's template (`templateFor`). */
  createFromTemplate(folderId: Id, name: string): Result<FileItem> {
    return this.createFile({ folderId, name, content: templateFor(kindOf(name)) });
  }

  rename(item: Item, name: string): Result {
    const next = name.trim();
    if (next === item.name) return ok(undefined);
    const r = this.#engine.enqueue({ type: 'rename', id: item.id, name: next });
    return r.ok ? ok(undefined, r.done) : fail(r.error);
  }
  /** Moves items into a folder. Refuses clashes and moves into the item's own subtree. */
  move(items: Item[], targetId: Id): Result<number> {
    let moved = 0;
    const dones: Promise<boolean>[] = [];
    for (const it of items) {
      if (!this.item(it.id) || this.parentId(this.item(it.id)!) === targetId) continue;
      const r = this.#engine.enqueue({ type: 'move', id: it.id, parentId: targetId });
      if (!r.ok) return fail(r.error);
      dones.push(r.done);
      moved++;
    }
    return ok(moved, allDone(dones));
  }
  /** Copies items (and folder subtrees) into a folder, renaming on clash. Returns the new top-level items. */
  copy(items: Item[], targetId: Id): Result<Item[]> {
    const made: Item[] = [];
    const dones: Promise<boolean>[] = [];
    for (const it of items) {
      const src = this.item(it.id);
      if (!src) continue;
      const id = src.type === 'folder' ? newId('d') : newId('f');
      const r = this.#engine.enqueue({
        type: 'copy',
        srcId: src.id,
        id,
        parentId: targetId,
        name: this.uniqueName(targetId, src.name),
      });
      if (!r.ok) return fail(r.error);
      dones.push(r.done);
      made.push(this.item(id)!);
    }
    return ok(made, allDone(dones));
  }
  setPinned(item: Item, pinned: boolean): Result {
    const r = this.#engine.enqueue({ type: 'pin', id: item.id, pinned });
    return r.ok ? ok(undefined, r.done) : fail(r.error);
  }
  setFolderMeta(id: Id, patch: FolderMetaPatch): Result {
    const r = this.#engine.enqueue({ type: 'meta', id, patch });
    return r.ok ? ok(undefined, r.done) : fail(r.error);
  }

  // ---- trash --------------------------------------------------------------------------------

  /** Trashes items and their subtrees. Pass the result to `restoreTrashed` to undo. */
  trash(items: Item[]): TrashedBatch {
    const entries: TrashedBatch['entries'] = [];
    const dones: Promise<boolean>[] = [];
    for (const it of items) {
      if (!this.item(it.id)) continue; // already gone with its parent
      const r = this.#engine.enqueue({ type: 'trash', id: it.id });
      if (r.ok && r.op.type === 'trash') {
        entries.push({ id: it.id, items: r.op.captured ?? [] });
        dones.push(r.done);
      } else if (!r.ok) toast.error(errorTitle(r.error), { description: r.error.message });
    }
    return { entries, done: allDone(dones) };
  }
  restoreTrashed(batch: TrashedBatch): Promise<boolean> {
    return allDone(
      batch.entries.flatMap((e) => {
        const r = this.#engine.enqueue({ type: 'restore', id: e.id, items: e.items });
        return r.ok ? [r.done] : [];
      }),
    );
  }
  /** Restore an entry of the trash list. */
  restore(item: Item): Promise<boolean> {
    const r = this.#engine.enqueue({ type: 'restore', id: item.id, items: [item] });
    return r.ok ? r.done : Promise.resolve(false);
  }
  deleteForever(item: Item): Promise<boolean> {
    const r = this.#engine.enqueue({ type: 'deleteForever', id: item.id });
    return r.ok ? r.done : Promise.resolve(false);
  }
  emptyTrash(): { count: number; done: Promise<boolean> } {
    const count = this.trashEntries().length;
    const r = this.#engine.enqueue({ type: 'emptyTrash' });
    return { count, done: r.ok ? r.done : Promise.resolve(false) };
  }
  /** Top-level trashed items, newest first (empty until `loadTrash` has run). */
  trashEntries(): TrashEntry[] {
    void this.#version;
    return this.#engine.trashView() ?? [];
  }
  get trashLoaded(): boolean {
    void this.#version;
    return this.#engine.trashView() !== null;
  }
  async loadTrash() {
    this.#engine.setTrash(await ep.listTrash());
  }

  // ---- content ------------------------------------------------------------------------------

  /** Checks the size limit and saves. Not optimistic: the caller shows the state and keeps the text on failure. */
  async saveContent(
    file: FileItem,
    body: string | Blob,
    onProgress?: (loaded: number, total: number) => void,
  ): Promise<FileItem> {
    const blob = typeof body === 'string' ? new Blob([body]) : body;
    if (this.limits && blob.size > this.limits.maxFileBytes)
      throw new ApiError(
        'file_too_large',
        `"${file.name}" is ${(blob.size / 1048576).toFixed(1)} MB; the limit is ${Math.round(this.limits.maxFileBytes / 1048576)} MB`,
        {
          local: true,
          details: { limit: this.limits.maxFileBytes, size: blob.size },
        },
      );
    return this.task<FileItem>(async () => {
      const r = await ep.saveContent(
        `/api/files/${file.id}`,
        blob,
        file.contentType || 'application/octet-stream',
        { onProgress },
      );
      remember(file.id, r.file.hash, blob);
      return { rev: r.rev, effect: { upsert: [r.file] }, value: r.file };
    });
  }

  #hoverTimer: ReturnType<typeof setTimeout> | undefined;
  /**
   * Prefetch once the pointer rests on a node (`HOVER_PREFETCH_MS`), so sweeping across the canvas fetches nothing.
   * `item` null: the pointer left.
   */
  hover(item: Item | null) {
    clearTimeout(this.#hoverTimer);
    if (item) this.#hoverTimer = setTimeout(() => this.prefetch(item), HOVER_PREFETCH_MS);
  }

  /** Warm the cache for a small file when its node is hovered or focused. */
  prefetch(item: Item) {
    if (item.type !== 'file' || !item.hash || item.size > PREFETCH_BYTES || blobs.has(item.hash))
      return;
    if (item.kind === 'file' || item.kind === 'html') return; // those are viewed through a URL
    loadBlob({ base: `/api/files/${item.id}` }, item.id, item.hash).catch(() => {});
  }

  /** A signed URL for the file's current content: reused while it has a few minutes left, unless `fresh`. */
  async rawUrl(fileId: Id, fresh = false): Promise<SignedUrl> {
    await this.whenIdle();
    const base = `/api/files/${fileId}`;
    const hash = this.file(fileId)?.hash;
    if (!hash) return ep.rawUrl(base);
    return rawUrls.get(`${base}@${hash}`, () => ep.rawUrl(base), fresh);
  }

  // ---- shares (not optimistic: the token comes from the server) ----------------------------

  shares = {
    list: (target?: Id) => ep.listShares(target),
    create: (body: {
      targetId: Id;
      permission: SharePermission;
      label?: string | null;
      expiresAt?: string | null;
      reuse?: boolean;
    }) =>
      this.task(async () => {
        const r = await ep.createShare(body);
        return { rev: r.rev, effect: { shares: { upsert: r.reused ? [] : [r.share] } }, value: r };
      }),
    update: (
      id: Id,
      patch: { permission?: SharePermission; label?: string | null; expiresAt?: string | null },
    ) =>
      this.task<Share>(async () => {
        const r = await ep.patchShare(id, patch);
        return { rev: r.rev, effect: { shares: { upsert: [r.share] } }, value: r.share };
      }),
    revoke: (id: Id) =>
      this.task<void>(async () => {
        const r = await ep.revokeShare(id);
        return { rev: r.rev, effect: { shares: { remove: [id] } } };
      }),
  };

  /** Everything below a folder (for downloads and counts). */
  subtree(item: Item): Item[] {
    return subtreeOf(this.t, item);
  }
}

export const store = new FolioStore();
export type { FolioStore };
export type { FileId, FolderId };
