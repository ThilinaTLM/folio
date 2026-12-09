/**
 * The pure core of the client cache (docs/architecture/client-cache.md): the tree model, the pending ops, how
 * an op changes the tree (`applyOps`), the local checks that mirror the server's rules (`checkOp`), and how a
 * server reply is merged into the snapshot (`mergeEffect`). No Svelte, no network: unit tested in tree.test.ts.
 *
 * view = applyOps(snapshot, pending). Rolling back an op is dropping it from `pending`.
 */
import { kindOf, nameProblem, uniqueName } from '@folio/shared';
import { ApiError } from './api.ts';
import type {
  FileItem,
  Folder,
  FolderColor,
  FolderSort,
  Id,
  Item,
  Limits,
  ShareMarker,
  TrashEntry,
} from './types.ts';

// ---- the tree -------------------------------------------------------------------------------

export interface Tree {
  rootId: Id;
  folders: ReadonlyMap<Id, Folder>;
  files: ReadonlyMap<Id, FileItem>;
  shares: readonly ShareMarker[];
}

export interface Snapshot {
  /** The server's tree revision this tree was read at (kept at +1 per confirmed write). */
  rev: number;
  tree: Tree;
}

export const emptyTree = (rootId: Id = ''): Tree => ({
  rootId,
  folders: new Map(),
  files: new Map(),
  shares: [],
});

const kidsCache = new WeakMap<Tree, Map<Id, Item[]>>();

/** Children by parent id, built once per tree object. */
export function childrenIndex(tree: Tree): Map<Id, Item[]> {
  let idx = kidsCache.get(tree);
  if (!idx) {
    idx = new Map();
    const push = (p: Id, i: Item) => {
      const a = idx!.get(p);
      if (a) a.push(i);
      else idx!.set(p, [i]);
    };
    for (const f of tree.folders.values()) if (f.parentId) push(f.parentId, f);
    for (const f of tree.files.values()) push(f.folderId, f);
    kidsCache.set(tree, idx);
  }
  return idx;
}

export const parentIdOf = (item: Item): Id | null =>
  item.type === 'folder' ? item.parentId : item.folderId;
export const itemIn = (tree: Tree, id: Id): Item | undefined =>
  tree.folders.get(id) ?? tree.files.get(id);

export function nameTaken(tree: Tree, parentId: Id, name: string, exceptId?: Id): boolean {
  return (childrenIndex(tree).get(parentId) ?? []).some(
    (c) => c.name === name && c.id !== exceptId,
  );
}

export function isDescendantOf(tree: Tree, item: Item, ancestorId: Id): boolean {
  let cur = tree.folders.get(parentIdOf(item) ?? '');
  for (let guard = 0; cur && guard < 10_000; guard++) {
    if (cur.id === ancestorId) return true;
    cur = cur.parentId ? tree.folders.get(cur.parentId) : undefined;
  }
  return false;
}

export function pathOfIn(tree: Tree, item: Item): string {
  const parts: string[] = [];
  let cur: Item | undefined = item;
  for (let guard = 0; cur && cur.id !== tree.rootId && guard < 10_000; guard++) {
    parts.push(cur.name);
    cur = tree.folders.get(parentIdOf(cur) ?? '');
  }
  return '/' + parts.reverse().join('/');
}

/** The item and everything under it. */
export function subtreeOf(tree: Tree, item: Item): Item[] {
  const idx = childrenIndex(tree);
  const out: Item[] = [];
  const walk = (i: Item) => {
    out.push(i);
    if (i.type === 'folder') for (const c of idx.get(i.id) ?? []) walk(c);
  };
  walk(item);
  return out;
}

// ---- ops ------------------------------------------------------------------------------------

export type FolderMetaPatch = {
  color?: FolderColor | null;
  icon?: string | null;
  description?: string | null;
  sort?: FolderSort | null;
};

interface OpBase {
  /** Local key of this op in the queue. */
  opId: string;
  /** ISO time the user acted (used for timestamps in the optimistic view). */
  at: string;
}

export type Op = OpBase &
  (
    | {
        type: 'createFolder';
        id: Id;
        parentId: Id;
        name: string;
        color?: FolderColor;
        icon?: string;
        description?: string;
      }
    | {
        type: 'createFile';
        id: Id;
        folderId: Id;
        name: string;
        kind: FileItem['kind'];
        contentType: string;
        size: number;
        content: Blob | string;
      }
    | { type: 'rename'; id: Id; name: string }
    | { type: 'move'; id: Id; parentId: Id }
    /** `id` is the new top item's id; its descendants get ids from the server (the view shows `${id}:${srcId}`). */
    | { type: 'copy'; srcId: Id; id: Id; parentId: Id; name: string }
    | { type: 'pin'; id: Id; pinned: boolean }
    | { type: 'meta'; id: Id; patch: FolderMetaPatch }
    | {
        type: 'trash';
        id: Id;
        /** The removed subtree and where it was: filled in on enqueue, for the trash list and for undo. */ captured?: Item[];
        originalPath?: string;
      }
    | { type: 'restore'; id: Id; items: Item[] }
    | { type: 'deleteForever'; id: Id }
    | { type: 'emptyTrash' }
  );

export type OpInput = Op extends infer O ? (O extends Op ? Omit<O, 'opId' | 'at'> : never) : never;

interface Draft {
  rootId: Id;
  folders: Map<Id, Folder>;
  files: Map<Id, FileItem>;
  shares: ShareMarker[];
}

const draftOf = (t: Tree): Draft => ({
  rootId: t.rootId,
  folders: new Map(t.folders),
  files: new Map(t.files),
  shares: [...t.shares],
});

function patchItem(d: Draft, id: Id, f: (i: Item) => Item) {
  const cur = d.folders.get(id) ?? d.files.get(id);
  if (!cur) return;
  const next = f(cur);
  if (next.type === 'folder') d.folders.set(id, next);
  else d.files.set(id, next);
}

function put(d: Draft, item: Item) {
  if (item.type === 'folder') d.folders.set(item.id, item);
  else d.files.set(item.id, item);
}

function removeSubtree(d: Draft, id: Id) {
  const t: Tree = d;
  const root = itemIn(t, id);
  if (!root) return;
  for (const i of subtreeOf({ ...t, folders: d.folders, files: d.files }, root)) {
    d.folders.delete(i.id);
    d.files.delete(i.id);
  }
  d.shares = d.shares.filter((s) => d.folders.has(s.targetId) || d.files.has(s.targetId));
}

function applyOne(d: Draft, op: Op) {
  switch (op.type) {
    case 'createFolder':
      put(d, {
        id: op.id,
        type: 'folder',
        parentId: op.parentId,
        name: op.name,
        color: op.color,
        icon: op.icon,
        description: op.description,
        createdAt: op.at,
        updatedAt: op.at,
        updatedBy: '',
      });
      break;
    case 'createFile':
      put(d, {
        id: op.id,
        type: 'file',
        folderId: op.folderId,
        name: op.name,
        kind: op.kind,
        contentType: op.contentType,
        size: op.size,
        hash: '',
        createdAt: op.at,
        updatedAt: op.at,
        updatedBy: '',
      });
      break;
    case 'rename':
      patchItem(
        d,
        op.id,
        (i) =>
          ({
            ...i,
            name: op.name,
            updatedAt: op.at,
            ...(i.type === 'file' ? { kind: kindOf(op.name) } : {}),
          }) as Item,
      );
      break;
    case 'move':
      patchItem(d, op.id, (i) =>
        i.type === 'folder'
          ? { ...i, parentId: op.parentId, updatedAt: op.at }
          : { ...i, folderId: op.parentId, updatedAt: op.at },
      );
      break;
    case 'copy': {
      const src = itemIn(d, op.srcId);
      if (!src) break;
      const tree: Tree = { ...d };
      for (const i of subtreeOf(tree, src)) {
        const top = i.id === src.id;
        const id = top ? op.id : `${op.id}:${i.id}`;
        const pid = parentIdOf(i);
        const parent = top ? op.parentId : pid === src.id ? op.id : `${op.id}:${pid}`;
        const base = {
          ...i,
          id,
          name: top ? op.name : i.name,
          pinnedAt: undefined,
          createdAt: op.at,
          updatedAt: op.at,
        };
        put(
          d,
          i.type === 'folder'
            ? ({ ...base, parentId: parent, builtin: null } as Folder)
            : ({ ...base, folderId: parent } as FileItem),
        );
      }
      break;
    }
    case 'pin':
      patchItem(d, op.id, (i) => ({ ...i, pinnedAt: op.pinned ? op.at : undefined }));
      break;
    case 'meta':
      patchItem(d, op.id, (i) => {
        if (i.type !== 'folder') return i;
        const p = op.patch;
        const next = { ...i, updatedAt: op.at };
        if (p.color !== undefined) next.color = p.color ?? undefined;
        if (p.icon !== undefined) next.icon = p.icon || undefined;
        if (p.description !== undefined) next.description = p.description?.trim() || undefined;
        if (p.sort !== undefined) next.sort = p.sort ?? undefined;
        return next;
      });
      break;
    case 'trash':
      removeSubtree(d, op.id);
      break;
    case 'restore':
      for (const i of op.items) put(d, { ...i, deletedAt: undefined, trashBatchId: undefined });
      break;
    default:
      break; // deleteForever / emptyTrash do not touch the tree
  }
}

const TREE_OPS = new Set<Op['type']>([
  'createFolder',
  'createFile',
  'rename',
  'move',
  'copy',
  'pin',
  'meta',
  'trash',
  'restore',
]);

/** The tree with `ops` applied on top. Returns `base` itself when nothing changes it. */
export function applyOps(base: Tree, ops: readonly Op[]): Tree {
  const relevant = ops.filter((o) => TREE_OPS.has(o.type));
  if (!relevant.length) return base;
  const d = draftOf(base);
  for (const op of relevant) applyOne(d, op);
  return d;
}

/** The trash list with `ops` applied on top (trashing adds an entry, restoring and deleting remove it). */
export function applyTrash(base: readonly TrashEntry[], ops: readonly Op[]): TrashEntry[] {
  let out = [...base];
  for (const op of ops) {
    if (op.type === 'trash' && op.captured?.length) {
      const item = { ...op.captured[0]!, deletedAt: op.at } as Item;
      out = [
        {
          item,
          originalPath: (op.originalPath ?? '/').replace(/\/[^/]*$/, '') || '/',
          count: op.captured.length,
        },
        ...out.filter((e) => e.item.id !== item.id),
      ];
    } else if (op.type === 'restore' || op.type === 'deleteForever')
      out = out.filter((e) => e.item.id !== op.id);
    else if (op.type === 'emptyTrash') out = [];
  }
  return out;
}

// ---- local checks ---------------------------------------------------------------------------

const refuse = (
  code: ConstructorParameters<typeof ApiError>[0],
  message: string,
  details?: Record<string, unknown>,
) => new ApiError(code, message, { local: true, details });

function checkName(name: string): ApiError | null {
  const p = nameProblem(name);
  return p ? refuse('invalid_name', p) : null;
}

/** The same rules as the server (name clash, cycle, size limit, name syntax). Null when the op may go. */
export function checkOp(tree: Tree, op: OpInput | Op, limits: Limits | null): ApiError | null {
  const where = (id: Id) => {
    const f = tree.folders.get(id);
    return f ? f.name || 'My files' : 'there';
  };
  switch (op.type) {
    case 'createFolder':
    case 'createFile': {
      const parent = op.type === 'createFolder' ? op.parentId : op.folderId;
      if (!tree.folders.has(parent))
        return refuse('not_found', 'The destination folder does not exist');
      const bad = checkName(op.name);
      if (bad) return bad;
      if (nameTaken(tree, parent, op.name))
        return refuse('name_conflict', `"${op.name}" already exists in ${where(parent)}`);
      if (op.type === 'createFile' && limits && op.size > limits.maxFileBytes)
        return refuse(
          'file_too_large',
          `"${op.name}" is ${formatBytes(op.size)}; the limit is ${formatBytes(limits.maxFileBytes)}`,
          { limit: limits.maxFileBytes, size: op.size },
        );
      return null;
    }
    case 'rename': {
      const item = itemIn(tree, op.id);
      if (!item) return refuse('not_found', 'That item no longer exists');
      if (op.name === item.name) return null;
      const bad = checkName(op.name);
      if (bad) return bad;
      if (item.type === 'folder' && item.builtin)
        return refuse('builtin_folder', builtinMsg(item, 'renamed'));
      if (nameTaken(tree, parentIdOf(item)!, op.name, item.id))
        return refuse('name_conflict', `"${op.name}" already exists here`);
      if (item.type === 'file' && kindOf(op.name) !== item.kind)
        return refuse('kind_mismatch', 'The new extension would change the file type');
      return null;
    }
    case 'move': {
      const item = itemIn(tree, op.id);
      const target = tree.folders.get(op.parentId);
      if (!item) return refuse('not_found', 'That item no longer exists');
      if (!target) return refuse('not_found', 'The destination folder does not exist');
      if (item.id === tree.rootId) return refuse('bad_request', 'The root folder cannot be moved');
      if (item.type === 'folder' && item.builtin)
        return refuse('builtin_folder', builtinMsg(item, 'moved'));
      if (parentIdOf(item) === op.parentId) return null;
      if (
        item.type === 'folder' &&
        (item.id === op.parentId || isDescendantOf(tree, target, item.id))
      )
        return refuse('cycle', `Can't move "${item.name}" into itself`);
      if (nameTaken(tree, op.parentId, item.name))
        return refuse('name_conflict', `"${item.name}" already exists in ${where(op.parentId)}`);
      return null;
    }
    case 'copy': {
      const src = itemIn(tree, op.srcId);
      const target = tree.folders.get(op.parentId);
      if (!src) return refuse('not_found', 'That item no longer exists');
      if (!target) return refuse('not_found', 'The destination folder does not exist');
      if (src.type === 'folder' && src.builtin)
        return refuse('builtin_folder', builtinMsg(src, 'copied'));
      if (src.type === 'folder' && (src.id === op.parentId || isDescendantOf(tree, target, src.id)))
        return refuse('cycle', `Can't copy "${src.name}" into itself`);
      if (nameTaken(tree, op.parentId, op.name))
        return refuse('name_conflict', `"${op.name}" already exists in ${where(op.parentId)}`);
      return null;
    }
    case 'pin':
    case 'meta':
    case 'trash':
      if (!itemIn(tree, op.id)) return refuse('not_found', 'That item no longer exists');
      if (op.type === 'trash' && op.id === tree.rootId)
        return refuse('bad_request', 'The root folder cannot be trashed');
      if (op.type === 'trash') {
        const f = tree.folders.get(op.id);
        if (f?.builtin) return refuse('builtin_folder', builtinMsg(f, 'trashed'));
      }
      return null;
    default:
      return null;
  }
}

/** True for a folder the server protects (Quick Shares). */
export const isBuiltin = (item: Item): boolean => item.type === 'folder' && !!item.builtin;
const builtinMsg = (f: Item, what: string) => `"${f.name}" is built in and cannot be ${what}`;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

/** A free name in `parentId`: `name`, or `name copy`, `name copy 2`... */
export function freeName(tree: Tree, parentId: Id, name: string, suffix = 'copy'): string {
  return uniqueName(
    (childrenIndex(tree).get(parentId) ?? []).map((c) => c.name),
    name,
    suffix,
  );
}

// ---- merging a server reply -----------------------------------------------------------------

/** What a confirmed write changed, already in client types. */
export interface Effect {
  upsert?: Item[];
  /** Items to remove with their subtrees. */
  remove?: Id[];
  shares?: { upsert?: ShareMarker[]; remove?: Id[] };
  /** The reply does not carry everything that changed (e.g. a restored folder's contents): refetch. */
  stale?: boolean;
}

export function mergeEffect(tree: Tree, effect: Effect | undefined): Tree {
  if (!effect) return tree;
  const d = draftOf(tree);
  for (const id of effect.remove ?? []) removeSubtree(d, id);
  for (const i of effect.upsert ?? []) put(d, i);
  if (effect.shares) {
    const gone = new Set(effect.shares.remove ?? []);
    const add = new Map((effect.shares.upsert ?? []).map((s) => [s.id, s]));
    d.shares = [...d.shares.filter((s) => !gone.has(s.id) && !add.has(s.id)), ...add.values()];
  }
  return d;
}

/**
 * How to treat the `Folio-Tree-Rev` of a reply, given the revision the snapshot is at:
 * exactly +1 (or equal, for writes that changed nothing) merges the entity and advances; anything else is a gap
 * (another tab, device or guest wrote) and the snapshot must be refetched.
 */
export function reconcileRev(known: number, got: number | null): 'advance' | 'same' | 'gap' {
  if (got === null || got === known) return 'same';
  return got === known + 1 ? 'advance' : 'gap';
}
