/**
 * The read interface components use (docs: lib/app/README.md "Store"): path resolution, listings, sorting, search.
 * It runs entirely on a `Tree` in memory, so navigating the canvas makes no requests. The signed-in store and the
 * public share model both extend it and only provide `tree`.
 */
import {
  childrenIndex,
  isDescendantOf,
  itemIn,
  nameTaken as nameTakenIn,
  parentIdOf,
  pathOfIn,
  freeName,
  type Tree,
} from './tree.ts';
import type {
  FileItem,
  Folder,
  FolderSort,
  Id,
  Item,
  Listing,
  ShareMarker,
  SortDir,
  SortKey,
} from './types.ts';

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

export { splitName } from '@folio/shared';

const EMPTY: Tree = { rootId: '', folders: new Map(), files: new Map(), shares: [] };

export abstract class TreeReader {
  /** The tree the UI shows (reactive). */
  abstract get tree(): Tree | null;
  protected get t(): Tree {
    return this.tree ?? EMPTY;
  }

  get rootId(): Id {
    return this.t.rootId;
  }
  get root(): Folder {
    return this.t.folders.get(this.t.rootId)!;
  }
  folder(id: Id | null | undefined): Folder | undefined {
    return id ? this.t.folders.get(id) : undefined;
  }
  file(id: Id): FileItem | undefined {
    return this.t.files.get(id);
  }
  item(id: Id): Item | undefined {
    return itemIn(this.t, id);
  }
  parentId(item: Item): Id | null {
    return parentIdOf(item);
  }
  /** Absolute path like `/projects/acme/q3-review.md`; `/` for the root. */
  pathOf(item: Item): string {
    return pathOfIn(this.t, item);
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
    for (let guard = 0; cur && guard < 10_000; guard++) {
      out.unshift(cur);
      cur = this.folder(cur.parentId);
    }
    return out;
  }
  /** Walks a path from the root. `''`, `/` and `.` resolve to the root. */
  resolve(path: string): Item | null {
    const parts = path.split('/').filter((p) => p && p !== '.');
    let cur: Item | undefined = this.root;
    for (const part of parts) {
      if (!cur || cur.type !== 'folder') return null;
      cur = this.children(cur.id).find((c) => c.name === part);
    }
    return cur ?? null;
  }
  isDescendant(item: Item, ancestorId: Id): boolean {
    return isDescendantOf(this.t, item, ancestorId);
  }

  // ---- listings -----------------------------------------------------------------------------

  /** Children of a folder, unsorted. */
  children(folderId: Id): Item[] {
    return childrenIndex(this.t).get(folderId) ?? [];
  }
  sorted<T extends Item>(
    items: T[],
    sort: { key: SortKey; dir: SortDir } = { key: 'name', dir: 'asc' },
    folderFirst = true,
  ): T[] {
    const mul = sort.dir === 'asc' ? 1 : -1;
    const cmp = (a: Item, b: Item) => {
      if (folderFirst && a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      let r = 0;
      if (sort.key === 'updated')
        r = a.updatedAt < b.updatedAt ? -1 : a.updatedAt > b.updatedAt ? 1 : 0;
      else if (sort.key === 'size')
        r = (a.type === 'file' ? a.size : 0) - (b.type === 'file' ? b.size : 0);
      else if (sort.key === 'kind') r = this.kindLabel(a).localeCompare(this.kindLabel(b));
      if (r === 0)
        r = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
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
  count(folderId: Id): number {
    return this.children(folderId).length;
  }
  pinned(): Item[] {
    return [...this.t.folders.values(), ...this.t.files.values()]
      .filter((i) => i.pinnedAt && i.id !== this.t.rootId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  /** Files by `updatedAt`, newest first. */
  recent(limit = 50): FileItem[] {
    return [...this.t.files.values()]
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
      .slice(0, limit);
  }
  /** Names and descriptions, ranked. */
  search(query: string, limit = 100): Item[] {
    const q = query.trim();
    if (!q) return [];
    const scored: [Item, number][] = [];
    for (const i of [...this.t.folders.values(), ...this.t.files.values()]) {
      if (i.id === this.t.rootId) continue;
      const s = Math.max(
        fuzzyScore(q, i.name),
        i.description?.toLowerCase().includes(q.toLowerCase()) ? 30 : 0,
      );
      if (s > 0) scored.push([i, s]);
    }
    return scored
      .sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name))
      .slice(0, limit)
      .map(([i]) => i);
  }
  /** Every item with its path (for the prompt and the move dialog). */
  all(): { item: Item; path: string }[] {
    return [...this.t.folders.values(), ...this.t.files.values()]
      .filter((i) => i.id !== this.t.rootId)
      .map((item) => ({ item, path: this.pathOf(item) }));
  }
  usedBytes(): number {
    let n = 0;
    for (const f of this.t.files.values()) n += f.size;
    return n;
  }

  // ---- names --------------------------------------------------------------------------------

  nameTaken(parentId: Id, name: string, exceptId?: Id): boolean {
    return nameTakenIn(this.t, parentId, name, exceptId);
  }
  /** `name`, or `name copy`, `name copy 2`, … until free. */
  uniqueName(parentId: Id, name: string, suffix = 'copy'): string {
    return freeName(this.t, parentId, name, suffix);
  }

  // ---- shares (markers from the tree) -------------------------------------------------------

  /** Active share markers of one target, or of everything when omitted. */
  sharesOf(targetId?: Id): ShareMarker[] {
    return targetId ? this.t.shares.filter((s) => s.targetId === targetId) : [...this.t.shares];
  }
  /** Shared when the item or any ancestor folder has an active share. */
  isShared(item: Item): boolean {
    if (this.sharesOf(item.id).length) return true;
    return this.ancestors(item).some((f) => f.id !== item.id && this.sharesOf(f.id).length);
  }
}
