import {
  isId,
  joinPath,
  normalizePath,
  splitPath,
  type FileDto,
  type FolderDto,
} from '@folio/shared';

export type Item =
  | { type: 'folder'; folder: FolderDto; path: string }
  | { type: 'file'; file: FileDto; path: string };

export const itemId = (i: Item) => (i.type === 'folder' ? i.folder.id : i.file.id);
export const itemName = (i: Item) => (i.type === 'folder' ? i.folder.name : i.file.name);

/** The folder/file graph of a tree (the owner's, or what a share exposes), with path lookups. */
export class TreeIndex {
  private folders = new Map<string, FolderDto>();
  private files = new Map<string, FileDto>();
  private kids = new Map<
    string,
    { folders: Map<string, FolderDto>; files: Map<string, FileDto> }
  >();

  constructor(
    readonly rootId: string,
    folders: FolderDto[],
    files: FileDto[],
  ) {
    for (const f of folders) this.addFolder(f);
    for (const f of files) this.addFile(f);
  }

  private bucket(id: string) {
    let b = this.kids.get(id);
    if (!b) this.kids.set(id, (b = { folders: new Map(), files: new Map() }));
    return b;
  }
  addFolder(f: FolderDto) {
    this.folders.set(f.id, f);
    if (f.parent_id && f.id !== this.rootId) this.bucket(f.parent_id).folders.set(f.name, f);
  }
  addFile(f: FileDto) {
    this.files.set(f.id, f);
    this.bucket(f.folder_id).files.set(f.name, f);
  }
  removeFile(id: string) {
    const f = this.files.get(id);
    if (!f) return;
    this.files.delete(id);
    this.kids.get(f.folder_id)?.files.delete(f.name);
  }
  removeFolder(id: string) {
    const f = this.folders.get(id);
    if (!f) return;
    for (const c of this.children(id)) {
      if (c.type === 'folder') this.removeFolder(c.folder.id);
      else this.removeFile(c.file.id);
    }
    this.folders.delete(id);
    if (f.parent_id) this.kids.get(f.parent_id)?.folders.delete(f.name);
    this.kids.delete(id);
  }

  get root(): FolderDto {
    return this.folders.get(this.rootId)!;
  }
  folder(id: string) {
    return this.folders.get(id);
  }
  file(id: string) {
    return this.files.get(id);
  }
  allFolders() {
    return [...this.folders.values()];
  }
  allFiles() {
    return [...this.files.values()];
  }

  pathOf(id: string): string {
    const segs: string[] = [];
    let cur: string | null | undefined = id;
    const f = this.files.get(id);
    if (f) {
      segs.unshift(f.name);
      cur = f.folder_id;
    }
    while (cur && cur !== this.rootId) {
      const d = this.folders.get(cur);
      if (!d) break;
      segs.unshift(d.name);
      cur = d.parent_id;
    }
    return '/' + segs.join('/');
  }

  childFolder(parentId: string, name: string) {
    return this.kids.get(parentId)?.folders.get(name);
  }
  childFile(parentId: string, name: string) {
    return this.kids.get(parentId)?.files.get(name);
  }

  children(folderId: string): Item[] {
    const b = this.kids.get(folderId);
    if (!b) return [];
    const base = this.pathOf(folderId);
    const folders = [...b.folders.values()]
      .sort((a, c) => a.name.localeCompare(c.name))
      .map((folder): Item => ({ type: 'folder', folder, path: joinPath(base, folder.name) }));
    const files = [...b.files.values()]
      .sort((a, c) => a.name.localeCompare(c.name))
      .map((file): Item => ({ type: 'file', file, path: joinPath(base, file.name) }));
    return [...folders, ...files];
  }

  /** A Folio path (`/a/b.md`, relative paths count from the root) or an id (`f_…`, `d_…`). */
  resolve(ref: string): Item | null {
    if (isId('d', ref) || isId('f', ref)) {
      const folder = this.folders.get(ref);
      if (folder) return { type: 'folder', folder, path: this.pathOf(ref) };
      const file = this.files.get(ref);
      return file ? { type: 'file', file, path: this.pathOf(ref) } : null;
    }
    const segs = splitPath(normalizePath(ref));
    let cur = this.root;
    if (!segs.length) return { type: 'folder', folder: cur, path: '/' };
    for (let i = 0; i < segs.length; i++) {
      const name = segs[i]!;
      const last = i === segs.length - 1;
      const d = this.childFolder(cur.id, name);
      if (d) {
        if (last) return { type: 'folder', folder: d, path: this.pathOf(d.id) };
        cur = d;
        continue;
      }
      const f = last ? this.childFile(cur.id, name) : undefined;
      return f ? { type: 'file', file: f, path: this.pathOf(f.id) } : null;
    }
    return null;
  }

  /** Every item below a folder, depth first. */
  walk(folderId: string): Item[] {
    const out: Item[] = [];
    for (const c of this.children(folderId)) {
      out.push(c);
      if (c.type === 'folder') out.push(...this.walk(c.folder.id));
    }
    return out;
  }
}
