/**
 * Reactive in-memory store standing in for the Folio API. Nothing is persisted: a reload resets it.
 * Use the singleton: `import { store } from '#lib/mock/index.ts'`. Reads are reactive when called
 * inside `$derived` / templates. Mutations return a `Result` when they can fail (name clash, cycle).
 */
import { kindOf } from '#lib/kinds.ts';
import * as seed from './seed.ts';
import type {
  ApiToken, Comment, CommentAnchor, FileItem, Folder, FolderColor, FolderSort, FormResponse, Id, Invite, Item,
  Listing, Result, Revision, Share, SharePermission, SortDir, SortKey, TrashEntry, User,
} from './types.ts';

const iso = () => new Date().toISOString();
let counter = 1000;
const newId = (prefix: string) => `${prefix}_${(++counter).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const clone = <T,>(v: T): T => structuredClone(v);
const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string): Result<never> => ({ ok: false, error });

/** Case-insensitive subsequence match score: 0 = no match, higher = better. */
export function fuzzyScore(query: string, text: string): number {
  const q = query.toLowerCase().trim();
  const t = text.toLowerCase();
  if (!q) return 1;
  const at = t.indexOf(q);
  if (at >= 0) return 100 - Math.min(at, 50) + (at === 0 ? 20 : 0);
  let qi = 0;
  let last = -2;
  let score = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) {
      score += last === i - 1 ? 3 : 1;
      last = i;
      qi++;
    }
  }
  return qi === q.length ? score : 0;
}

export function splitName(name: string): { stem: string; ext: string } {
  const m = /^(.*?)(\.form\.yaml|\.[^.]+)$/.exec(name);
  return m && m[1] ? { stem: m[1], ext: m[2] } : { stem: name, ext: '' };
}

class FolioStore {
  users = $state<User[]>(clone(seed.users));
  folders = $state<Folder[]>(clone(seed.folders));
  files = $state<FileItem[]>(clone(seed.files));
  contents = $state<Record<Id, string>>(clone(seed.contents));
  revisions = $state<Revision[]>(clone(seed.revisions));
  shares = $state<Share[]>(clone(seed.shares));
  comments = $state<Comment[]>(clone(seed.comments));
  formResponses = $state<FormResponse[]>(clone(seed.formResponses));
  apiTokens = $state<ApiToken[]>(clone(seed.apiTokens));
  invites = $state<Invite[]>(clone(seed.invites));

  /** The signed-in user. */
  me = $derived(this.users.find((u) => u.id === seed.ME)!);
  rootId = seed.ROOT;
  quota = seed.storageQuota;

  #folderIndex = $derived(new Map(this.folders.map((f) => [f.id, f])));
  #fileIndex = $derived(new Map(this.files.map((f) => [f.id, f])));

  // ---- lookups ------------------------------------------------------------------------------

  get root(): Folder {
    return this.#folderIndex.get(this.rootId)!;
  }
  user(id: Id | undefined): User | undefined {
    return this.users.find((u) => u.id === id);
  }
  /** Display name of whoever last changed an item (a person or an agent). */
  actorName(id: Id): string {
    return this.user(id)?.name ?? id;
  }
  isAgent(id: Id): boolean {
    return this.user(id)?.kind === 'agent';
  }
  folder(id: Id | null | undefined): Folder | undefined {
    return id ? this.#folderIndex.get(id) : undefined;
  }
  file(id: Id): FileItem | undefined {
    return this.#fileIndex.get(id);
  }
  item(id: Id): Item | undefined {
    return this.#folderIndex.get(id) ?? this.#fileIndex.get(id);
  }
  parentId(item: Item): Id | null {
    return item.type === 'folder' ? item.parentId : item.folderId;
  }
  /** Absolute path like `/projects/acme/q3-review.md`; `/` for the root. Works for trashed items too. */
  pathOf(item: Item): string {
    const parts: string[] = [];
    let cur: Item | undefined = item;
    while (cur && cur.id !== this.rootId) {
      parts.push(cur.name);
      cur = this.folder(this.parentId(cur));
    }
    return '/' + parts.reverse().join('/');
  }
  /** The URL of an item in the app: `/files/projects/acme`. */
  hrefOf(item: Item): string {
    const p = this.pathOf(item);
    return p === '/' ? '/files' : '/files' + p.split('/').map(encodeURIComponent).join('/');
  }
  /** Folders from the root down to (and including) `folder`. */
  ancestors(item: Item): Folder[] {
    const out: Folder[] = [];
    let cur = item.type === 'folder' ? item : this.folder(item.folderId);
    while (cur) {
      out.unshift(cur);
      cur = this.folder(cur.parentId);
    }
    return out;
  }
  /** Walks a path from the root through non-trashed items. `''`, `/` and `.` resolve to the root. */
  resolve(path: string): Item | null {
    const parts = path.split('/').filter((p) => p && p !== '.');
    let cur: Item = this.root;
    for (const part of parts) {
      if (cur.type !== 'folder') return null;
      const next: Item | undefined = this.children(cur.id).find((c) => c.name === part);
      if (!next) return null;
      cur = next;
    }
    return cur;
  }
  isDescendant(item: Item, ancestorId: Id): boolean {
    let cur = this.folder(this.parentId(item));
    while (cur) {
      if (cur.id === ancestorId) return true;
      cur = this.folder(cur.parentId);
    }
    return false;
  }

  // ---- listings -----------------------------------------------------------------------------

  /** Non-trashed children of a folder, unsorted. */
  children(folderId: Id): Item[] {
    return [
      ...this.folders.filter((f) => f.parentId === folderId && !f.deletedAt),
      ...this.files.filter((f) => f.folderId === folderId && !f.deletedAt),
    ];
  }
  /** Sort items in place order: `folderFirst` keeps folders ahead of files. */
  sorted<T extends Item>(items: T[], sort: { key: SortKey; dir: SortDir } = { key: 'name', dir: 'asc' }, folderFirst = true): T[] {
    const mul = sort.dir === 'asc' ? 1 : -1;
    const cmp = (a: Item, b: Item) => {
      if (folderFirst && a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      let r = 0;
      if (sort.key === 'updated') r = a.updatedAt < b.updatedAt ? -1 : a.updatedAt > b.updatedAt ? 1 : 0;
      else if (sort.key === 'size') r = (a.type === 'file' ? a.size : 0) - (b.type === 'file' ? b.size : 0);
      else if (sort.key === 'kind') r = this.kindLabel(a).localeCompare(this.kindLabel(b));
      if (r === 0) r = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      return r * mul;
    };
    return [...items].sort(cmp);
  }
  kindLabel(item: Item): string {
    return item.type === 'folder' ? 'Folder' : item.kind;
  }
  /** Folder listing: pinned first, then folders, then files, in the folder's own sort (or `sort`). */
  list(folderId: Id, sort?: FolderSort): Listing {
    const by = sort ?? this.folder(folderId)?.sort ?? { key: 'name', dir: 'asc' };
    const all = this.children(folderId);
    const s = (xs: Item[]) => this.sorted(xs, by, false);
    return {
      pinned: s(all.filter((i) => i.pinnedAt)),
      folders: s(all.filter((i) => !i.pinnedAt && i.type === 'folder')) as Folder[],
      files: s(all.filter((i) => !i.pinnedAt && i.type === 'file')) as FileItem[],
    };
  }
  /** Number of non-trashed children. */
  count(folderId: Id): number {
    return this.children(folderId).length;
  }
  pinned(): Item[] {
    return [...this.folders, ...this.files].filter((i) => i.pinnedAt && !i.deletedAt && i.id !== this.rootId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  /** Files by `updatedAt`, newest first. */
  recent(limit = 50): FileItem[] {
    return this.files.filter((f) => !f.deletedAt).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, limit);
  }
  /** Names and descriptions, ranked. */
  search(query: string, limit = 100): Item[] {
    const q = query.trim();
    if (!q) return [];
    const scored: [Item, number][] = [];
    for (const i of [...this.folders, ...this.files]) {
      if (i.deletedAt || i.id === this.rootId) continue;
      const s = Math.max(fuzzyScore(q, i.name), i.description?.toLowerCase().includes(q.toLowerCase()) ? 30 : 0);
      if (s > 0) scored.push([i, s]);
    }
    return scored.sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)).slice(0, limit).map(([i]) => i);
  }
  /** Every non-trashed item with its path (for the palette and the move dialog). */
  all(): { item: Item; path: string }[] {
    return [...this.folders, ...this.files]
      .filter((i) => !i.deletedAt && i.id !== this.rootId)
      .map((item) => ({ item, path: this.pathOf(item) }));
  }
  usedBytes(): number {
    return seed.storageBase + this.files.filter((f) => !f.deletedAt).reduce((n, f) => n + f.size, 0);
  }
  content(fileId: Id): string | undefined {
    return this.contents[fileId];
  }
  setContent(fileId: Id, text: string, message?: string): void {
    const f = this.file(fileId);
    if (!f) return;
    this.contents[fileId] = text;
    f.size = new TextEncoder().encode(text).length;
    f.version += 1;
    f.updatedAt = iso();
    f.updatedBy = this.me.id;
    this.revisions.push({ fileId, version: f.version, size: f.size, authorId: this.me.id, message, createdAt: iso() });
  }
  revisionsOf(fileId: Id): Revision[] {
    return this.revisions.filter((r) => r.fileId === fileId).sort((a, b) => b.version - a.version);
  }
  responsesOf(fileId: Id): FormResponse[] {
    return this.formResponses.filter((r) => r.fileId === fileId);
  }

  // ---- names --------------------------------------------------------------------------------

  nameTaken(parentId: Id, name: string, exceptId?: Id): boolean {
    return this.children(parentId).some((c) => c.name === name && c.id !== exceptId);
  }
  /** `name`, or `name copy`, `name copy 2`, … until free. */
  uniqueName(parentId: Id, name: string, suffix = 'copy'): string {
    if (!this.nameTaken(parentId, name)) return name;
    const { stem, ext } = splitName(name);
    for (let n = 1; ; n++) {
      const candidate = `${stem} ${suffix}${n > 1 ? ' ' + n : ''}${ext}`;
      if (!this.nameTaken(parentId, candidate)) return candidate;
    }
  }
  #validName(name: string): string | null {
    if (!name.trim()) return 'Name is required';
    if (/[\\/]/.test(name)) return 'Names cannot contain slashes';
    if (name.length > 255) return 'Name is too long';
    return null;
  }

  // ---- create / edit ------------------------------------------------------------------------

  createFolder(input: { parentId: Id; name: string; color?: FolderColor; icon?: string; description?: string }): Result<Folder> {
    const name = input.name.trim();
    const bad = this.#validName(name);
    if (bad) return fail(bad);
    if (this.nameTaken(input.parentId, name)) return fail(`"${name}" already exists here`);
    const now = iso();
    const f: Folder = {
      id: newId('d'), type: 'folder', ownerId: this.me.id, parentId: input.parentId, name,
      color: input.color, icon: input.icon || undefined, description: input.description?.trim() || undefined,
      createdAt: now, updatedAt: now, updatedBy: this.me.id,
    };
    this.folders.push(f);
    this.#touch(input.parentId);
    return ok(this.folder(f.id)!);
  }
  createFile(input: { folderId: Id; name: string; content?: string; size?: number }): Result<FileItem> {
    const name = input.name.trim();
    const bad = this.#validName(name);
    if (bad) return fail(bad);
    if (this.nameTaken(input.folderId, name)) return fail(`"${name}" already exists here`);
    const now = iso();
    const id = newId('f');
    const kind = kindOf(name);
    if (input.content !== undefined) this.contents[id] = input.content;
    this.files.push({
      id, type: 'file', ownerId: this.me.id, folderId: input.folderId, name, kind, version: 1,
      size: input.size ?? new TextEncoder().encode(input.content ?? '').length, contentType: 'application/octet-stream',
      createdAt: now, updatedAt: now, updatedBy: this.me.id,
    });
    this.#touch(input.folderId);
    return ok(this.file(id)!);
  }
  rename(item: Item, name: string): Result {
    const next = name.trim();
    if (next === item.name) return ok(undefined);
    const bad = this.#validName(next);
    if (bad) return fail(bad);
    if (this.nameTaken(this.parentId(item)!, next, item.id)) return fail(`"${next}" already exists here`);
    const live = this.item(item.id)!;
    live.name = next;
    if (live.type === 'file') live.kind = kindOf(next);
    this.#stamp(live);
    return ok(undefined);
  }
  /** Moves items into a folder. Rejects clashes and moves into the item's own subtree. */
  move(items: Item[], targetId: Id): Result<number> {
    const target = this.folder(targetId);
    if (!target || target.deletedAt) return fail('Destination does not exist');
    let moved = 0;
    for (const it of items) {
      const live = this.item(it.id);
      if (!live) continue;
      if (this.parentId(live) === targetId) continue;
      if (live.type === 'folder' && (live.id === targetId || this.isDescendant(target, live.id)))
        return fail(`Can't move "${live.name}" into itself`);
      if (this.nameTaken(targetId, live.name)) return fail(`"${live.name}" already exists in ${target.name || 'My files'}`);
      if (live.type === 'folder') live.parentId = targetId;
      else live.folderId = targetId;
      this.#stamp(live);
      moved++;
    }
    return ok(moved);
  }
  /** Copies items (and folder subtrees) into a folder, renaming on clash. Returns the new top-level items. */
  copy(items: Item[], targetId: Id): Result<Item[]> {
    if (!this.folder(targetId)) return fail('Destination does not exist');
    const made: Item[] = [];
    const copyOne = (src: Item, parent: Id, top: boolean): Item => {
      const name = top ? this.uniqueName(parent, src.name) : src.name;
      const now = iso();
      if (src.type === 'file') {
        const id = newId('f');
        const text = this.contents[src.id];
        if (text !== undefined) this.contents[id] = text;
        this.files.push({ ...clone($state.snapshot(src)), id, name, folderId: parent, version: 1, pinnedAt: undefined, createdAt: now, updatedAt: now, updatedBy: this.me.id });
        return this.file(id)!;
      }
      const id = newId('d');
      this.folders.push({ ...clone($state.snapshot(src)), id, name, parentId: parent, pinnedAt: undefined, createdAt: now, updatedAt: now, updatedBy: this.me.id });
      for (const child of this.children(src.id)) copyOne(child, id, false);
      return this.folder(id)!;
    };
    for (const it of items) {
      const src = this.item(it.id);
      if (!src) continue;
      if (src.type === 'folder' && (src.id === targetId || this.isDescendant(this.folder(targetId)!, src.id)))
        return fail(`Can't copy "${src.name}" into itself`);
      made.push(copyOne(src, targetId, true));
    }
    return ok(made);
  }
  setPinned(item: Item, pinned: boolean): void {
    const live = this.item(item.id);
    if (live) live.pinnedAt = pinned ? iso() : undefined;
  }
  setFolderMeta(id: Id, meta: { color?: FolderColor | null; icon?: string | null; description?: string | null; sort?: FolderSort | null }): void {
    const f = this.folder(id);
    if (!f) return;
    if (meta.color !== undefined) f.color = meta.color ?? undefined;
    if (meta.icon !== undefined) f.icon = meta.icon || undefined;
    if (meta.description !== undefined) f.description = meta.description?.trim() || undefined;
    if (meta.sort !== undefined) f.sort = meta.sort ?? undefined;
    this.#stamp(f);
  }
  #stamp(item: Item) {
    item.updatedAt = iso();
    item.updatedBy = this.me.id;
  }
  #touch(folderId: Id) {
    const f = this.folder(folderId);
    if (f) f.updatedAt = iso();
  }

  // ---- trash --------------------------------------------------------------------------------

  /** Trashes items and their subtrees as one unit. Returns the batch id (pass it to `restoreBatch` to undo). */
  trash(items: Item[]): Id {
    const batch = newId('b');
    const at = iso();
    const mark = (it: Item) => {
      const live = this.item(it.id);
      if (!live || live.deletedAt) return;
      live.deletedAt = at;
      live.trashBatchId = batch;
      if (live.type === 'folder') this.children(live.id).forEach(mark);
    };
    items.forEach(mark);
    return batch;
  }
  #batch(batchId: Id): Item[] {
    return [...this.folders, ...this.files].filter((i) => i.trashBatchId === batchId);
  }
  /** Restores a whole batch. Items whose parent is gone go to the root; clashes get a ` restored` suffix. */
  restoreBatch(batchId: Id): void {
    const members = this.#batch(batchId);
    const ids = new Set(members.map((m) => m.id));
    // Restore parents before children so name checks see them.
    const tops = members.filter((m) => !ids.has(this.parentId(m) ?? ''));
    for (const m of members) {
      m.deletedAt = undefined;
      m.trashBatchId = undefined;
    }
    for (const top of tops) {
      const parent = this.folder(this.parentId(top));
      if (!parent || parent.deletedAt) {
        if (top.type === 'folder') top.parentId = this.rootId;
        else top.folderId = this.rootId;
      }
      const pid = this.parentId(top)!;
      if (this.children(pid).some((c) => c.name === top.name && c.id !== top.id)) {
        const taken = top.name;
        top.name = this.uniqueName(pid, taken, 'restored');
      }
    }
  }
  restore(item: Item): void {
    if (item.trashBatchId) this.restoreBatch(item.trashBatchId);
  }
  /** Top-level trashed items (a trashed folder's contents are not listed separately), newest first. */
  trashEntries(): TrashEntry[] {
    const all: Item[] = [...this.folders, ...this.files].filter((i) => i.deletedAt);
    return all
      .filter((i) => {
        const p = this.folder(this.parentId(i));
        return !(p?.deletedAt && p.trashBatchId === i.trashBatchId);
      })
      .map((item) => ({
        item,
        originalPath: this.pathOf(item).replace(/\/[^/]*$/, '') || '/',
        count: this.#batch(item.trashBatchId!).length,
      }))
      .sort((a, b) => (a.item.deletedAt! < b.item.deletedAt! ? 1 : -1));
  }
  deleteForever(item: Item): void {
    const batch = item.trashBatchId;
    if (!batch) return;
    const gone = new Set(this.#batch(batch).map((i) => i.id));
    this.#purge(gone);
  }
  emptyTrash(): number {
    const gone = new Set([...this.folders, ...this.files].filter((i) => i.deletedAt).map((i) => i.id));
    this.#purge(gone);
    return gone.size;
  }
  #purge(ids: Set<Id>) {
    this.folders = this.folders.filter((f) => !ids.has(f.id));
    this.files = this.files.filter((f) => !ids.has(f.id));
    for (const id of ids) delete this.contents[id];
    this.comments = this.comments.filter((c) => !ids.has(c.fileId));
    this.shares = this.shares.filter((s) => !ids.has(s.targetId));
  }

  // ---- comments -----------------------------------------------------------------------------

  /** Top-level threads of a file with their replies. */
  threads(fileId: Id): { root: Comment; replies: Comment[] }[] {
    const mine = this.comments.filter((c) => c.fileId === fileId);
    return mine
      .filter((c) => !c.parentId)
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
      .map((root) => ({ root, replies: mine.filter((c) => c.parentId === root.id).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)) }));
  }
  addComment(input: { fileId: Id; body: string; anchor?: CommentAnchor }): Comment {
    const f = this.file(input.fileId);
    const c: Comment = {
      id: newId('c'), fileId: input.fileId, authorId: this.me.id, authorName: this.me.name, body: input.body,
      anchor: input.anchor, fileVersion: f?.version ?? 1, createdAt: iso(),
    };
    this.comments.push(c);
    return c;
  }
  reply(parentId: Id, body: string): Comment | null {
    const parent = this.comments.find((c) => c.id === parentId);
    if (!parent) return null;
    const c: Comment = {
      id: newId('c'), fileId: parent.fileId, parentId: parent.parentId ?? parent.id, authorId: this.me.id,
      authorName: this.me.name, body, fileVersion: this.file(parent.fileId)?.version ?? 1, createdAt: iso(),
    };
    this.comments.push(c);
    return c;
  }
  resolveComment(id: Id, resolved = true): void {
    const c = this.comments.find((x) => x.id === id);
    if (c) c.resolvedAt = resolved ? iso() : undefined;
  }

  // ---- shares -------------------------------------------------------------------------------

  /** Active (not revoked) shares of one target, or of everything when omitted. */
  sharesOf(targetId?: Id): Share[] {
    return this.shares.filter((s) => !s.revokedAt && (!targetId || s.targetId === targetId));
  }
  /** Shared when the item or any ancestor folder has an active share. */
  isShared(item: Item): boolean {
    if (this.sharesOf(item.id).length) return true;
    return this.ancestors(item).some((f) => f.id !== item.id && this.sharesOf(f.id).length);
  }
  /** Returns the share and the full link token (only available now). */
  createShare(input: { targetId: Id; permission: SharePermission; label?: string; expiresAt?: string }): { share: Share; token: string } | null {
    const target = this.item(input.targetId);
    if (!target) return null;
    const token = 'fols_' + Math.random().toString(36).slice(2, 14);
    const share: Share = {
      id: newId('s'), tokenPrefix: token.slice(0, 9), targetType: target.type, targetId: target.id,
      permission: input.permission, label: input.label, expiresAt: input.expiresAt, createdBy: this.me.id, createdAt: iso(), token,
    };
    this.shares.push(share);
    return { share: this.shares.at(-1)!, token };
  }
  revokeShare(id: Id): void {
    const s = this.shares.find((x) => x.id === id);
    if (s) s.revokedAt = iso();
  }

  // --- share agent ---
  /** Every share including revoked and expired ones (the /shared page filters). */
  allShares(): Share[] {
    return this.shares;
  }
  /** Public lookup: null for unknown, revoked, expired or trashed targets (all look the same to a guest). */
  shareByToken(token: string): { share: Share; target: Item } | null {
    const share = this.shares.find((s) => s.token === token);
    if (!share || share.revokedAt) return null;
    if (share.expiresAt && new Date(share.expiresAt).getTime() <= Date.now()) return null;
    const target = this.item(share.targetId);
    if (!target || target.deletedAt) return null;
    return { share, target };
  }
  updateShare(id: Id, patch: { permission?: SharePermission; label?: string | null; expiresAt?: string | null }): void {
    const s = this.shares.find((x) => x.id === id);
    if (!s) return;
    if (patch.permission) s.permission = patch.permission;
    if (patch.label !== undefined) s.label = patch.label || undefined;
    if (patch.expiresAt !== undefined) s.expiresAt = patch.expiresAt || undefined;
  }
  /** A comment from a guest on a comment share. */
  addGuestComment(input: { fileId: Id; body: string; authorName: string; shareId: Id; anchor?: CommentAnchor }): Comment {
    const f = this.file(input.fileId);
    const c: Comment = {
      id: newId('c'), fileId: input.fileId, authorName: input.authorName, body: input.body, anchor: input.anchor,
      fileVersion: f?.version ?? 1, createdAt: iso(),
    };
    this.comments.push(c);
    return c;
  }
  // --- end share agent ---

  // --- forms ---
  /** `folio form open|close`: metadata only, no revision. */
  setFormState(fileId: Id, state: 'open' | 'closed'): void {
    const f = this.file(fileId);
    if (f) f.state = state;
  }
  /** A guest submission (what `POST /api/public/:token/responses` does). Records the current form version. */
  submitResponse(fileId: Id, answers: FormResponse['answers'], shareId?: Id): FormResponse {
    const f = this.file(fileId);
    const r: FormResponse = { id: newId('r'), fileId, formVersion: f?.version ?? 1, answers, shareId, submittedAt: iso() };
    this.formResponses.push(r);
    return this.formResponses.at(-1)!;
  }
  deleteResponse(id: Id): void {
    const i = this.formResponses.findIndex((r) => r.id === id);
    if (i >= 0) this.formResponses.splice(i, 1);
  }
  // --- end forms ---
  // --- file page ---
  /** Demo: someone else saves a new version while you are editing (drives the conflict banner). */
  externalWrite(fileId: Id, text: string, authorId: Id, message?: string): void {
    const f = this.file(fileId);
    if (!f) return;
    this.contents[fileId] = text;
    f.size = new TextEncoder().encode(text).length;
    f.version += 1;
    f.updatedAt = iso();
    f.updatedBy = authorId;
    this.revisions.push({ fileId, version: f.version, size: f.size, authorId, message, createdAt: iso() });
  }
  // --- end file page ---
}

export const store = new FolioStore();
export type { FolioStore };
