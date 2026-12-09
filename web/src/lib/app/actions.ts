/**
 * Item operations shared by menus, the selection bar, shortcuts and the palette.
 * Everything that touches the store and needs feedback (toasts, navigation) lives here,
 * so every entry point behaves the same.
 */
import { goto } from '$app/navigation';
import { toast } from '@ui-sdk/svelte/toast';
import type { MenuEntry } from '#lib/components/index.ts';
import { folderColors } from '#lib/folderColors.ts';
import { store, type FolderColor, type Item, type TrashedBatch } from '#lib/store/index.ts';
import { isBuiltin } from '#lib/store/tree.ts';
import { loadBlob } from '#lib/store/content.ts';
import { pickAndUpload } from '#lib/store/upload.svelte.ts';
import {
  FolderMove,
  Download,
  Duplicate,
  ExternalLink,
  Path,
  Pencil,
  Pin,
  PinOff,
  Share,
  Trash,
  Upload,
} from '#lib/icons/index.ts';
import { plural } from './format.ts';
import { ui } from './ui.svelte.ts';

/** The last change ⌘Z takes back: a trash or a move. Each undo runs at most once (toast or key). */
let lastUndo: (() => void) | null = null;
function once(run: () => void) {
  let done = false;
  const undo = () => {
    if (done) return;
    done = true;
    if (lastUndo === undo) lastUndo = null;
    run();
  };
  return undo;
}

export function open(item: Item) {
  goto(store.hrefOf(item));
}

export function trashItems(items: Item[]) {
  // Built-in folders stay; the rest of the selection is trashed.
  items = items.filter((i) => !isBuiltin(i));
  if (!items.length) return;
  const batch = store.trash(items);
  if (!batch.entries.length) return;
  const undo = once(() => undoTrash(batch));
  lastUndo = undo;
  // The confirmation waits for the server, so it can never be followed by an error about the same action.
  void batch.done.then((ok) => {
    if (!ok) {
      if (lastUndo === undo) lastUndo = null;
      return;
    }
    toast(
      items.length === 1
        ? `Moved “${items[0].name}” to trash`
        : `Moved ${plural(items.length, 'item')} to trash`,
      { action: { label: 'Undo', onAction: undo } },
    );
  });
}

function undoTrash(batch: TrashedBatch) {
  void store.restoreTrashed(batch).then((ok) => ok && toast('Restored from trash'));
}

/** Takes back the last trash or move (⌘Z; the toasts' Undo does the same). */
export function undoLast() {
  lastUndo?.();
}

export async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copied ${what}`);
  } catch {
    toast.error('Could not copy to clipboard');
  }
}

export const copyPath = (item: Item) => copyText(store.pathOf(item), 'path');

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Downloads files one by one (from the content cache when possible) and folders as a zip (`/api/folders/:id/zip`). */
export async function download(items: Item[]) {
  for (const it of items) {
    if (it.type === 'folder') {
      const a = document.createElement('a');
      a.href = `/api/folders/${it.id}/zip`;
      a.download = `${it.name || 'files'}.zip`;
      document.body.append(a);
      a.click();
      a.remove();
      continue;
    }
    try {
      await store.whenIdle();
      saveBlob(
        await loadBlob({ base: `/api/files/${it.id}` }, it.id, store.file(it.id)?.hash),
        it.name,
      );
    } catch (e) {
      toast.error(`Could not download “${it.name}”`, {
        description: e instanceof Error ? e.message : undefined,
      });
    }
  }
}

export function setPinned(items: Item[], pinned: boolean) {
  const dones: Promise<boolean>[] = [];
  for (const i of items) {
    const r = store.setPinned(i, pinned);
    if (!r.ok) return void toast.error(r.error);
    if (r.done) dones.push(r.done);
  }
  void Promise.all(dones).then((r) => r.every(Boolean) && toast(pinned ? 'Pinned' : 'Unpinned'));
}

/** Moves (or copies) items into a folder; a move can be undone from its toast or with ⌘Z. */
export function moveInto(items: Item[], targetId: string, copy = false) {
  const from = items.map((i) => ({ id: i.id, parentId: store.parentId(store.item(i.id) ?? i) }));
  const res = copy ? store.copy(items, targetId) : store.move(items, targetId);
  if (!res.ok) toast.error(res.error);
  else {
    const where = store.folder(targetId)?.name || 'My files';
    const what = items.length === 1 ? `“${items[0].name}”` : plural(items.length, 'item');
    const undo = copy ? undefined : once(() => moveBack(from));
    if (undo) lastUndo = undo;
    void res.done?.then(
      (ok) =>
        ok &&
        toast(
          `${copy ? 'Copied' : 'Moved'} ${what} to ${where}`,
          undo && { action: { label: 'Undo', onAction: undo } },
        ),
    );
  }
  return res.ok;
}

function moveBack(from: { id: string; parentId: string | null }[]) {
  const back = new Map<string, Item[]>();
  for (const f of from) {
    const it = store.item(f.id);
    if (!it || !f.parentId || store.parentId(it) === f.parentId) continue;
    back.set(f.parentId, [...(back.get(f.parentId) ?? []), it]);
  }
  const dones: Promise<boolean>[] = [];
  for (const [parentId, its] of back) {
    const r = store.move(its, parentId);
    if (!r.ok) return void toast.error(r.error);
    if (r.done) dones.push(r.done);
  }
  void Promise.all(dones).then((r) => r.every(Boolean) && toast('Moved back'));
}

/** What "New" can make: a folder, a file of each kind that has a template, or an upload. */
export type NewKind = 'folder' | 'markdown' | 'sheet' | 'html' | 'excalidraw' | 'drawio' | 'upload';

/**
 * The New section: a folder, one button per file kind, upload. Values are `new:<NewKind>`; pass the menu to
 * `Tool menu` (or spread it into a context menu) and run it with `onNew` (FolderCanvas owns the handlers).
 */
export const newMenu: MenuEntry[] = [
  { type: 'label', label: 'New' },
  { value: 'new:folder', label: 'Folder', art: 'folder', shortcut: 'n', group: 'tiles' },
  { value: 'new:markdown', label: 'Markdown', art: 'markdown', group: 'tiles' },
  { value: 'new:sheet', label: 'CSV', art: 'sheet', group: 'tiles' },
  { value: 'new:html', label: 'HTML', art: 'html', group: 'tiles' },
  { value: 'new:excalidraw', label: 'Excalidraw', art: 'excalidraw', group: 'tiles' },
  { value: 'new:drawio', label: 'draw.io', art: 'drawio', group: 'tiles' },
  { value: 'new:upload', label: 'Upload files', icon: Upload, shortcut: 'u', group: 'tiles' },
];
export const isNew = (value: string) => value.startsWith('new:');

/**
 * Context/“more” menu for one or more items, as an action grid: a section of icon buttons titled with the item's
 * name, the colour swatches (with `colors`, for a folder you right-clicked), then Move to trash as a row. Pair with
 * `runItemAction`.
 */
export function itemMenu(items: Item[], opts: { colors?: boolean } = {}): MenuEntry[] {
  const one = items.length === 1 ? items[0] : null;
  const allPinned = items.every((i) => i.pinnedAt);
  const folderOnly = items.length === 1 && items[0].type === 'folder';
  const tile = { group: 'tiles' } as const;
  /** A built-in folder (Quick Shares) can't be renamed, moved, copied or trashed. */
  const locked = items.some(isBuiltin);
  const current = folderOnly ? ((items[0] as { color?: string }).color ?? '') : null;
  return [
    {
      type: 'label',
      label: one ? (one.type === 'folder' ? 'Folder' : 'File') : plural(items.length, 'item'),
    },
    ...(one ? [{ value: 'open', label: 'Open', icon: ExternalLink, ...tile } as MenuEntry] : []),
    { value: 'share', label: 'Share', icon: Share, disabled: !one, ...tile },
    { value: 'download', label: 'Download', icon: Download, ...tile },
    ...(one && !locked
      ? [{ value: 'rename', label: 'Rename', icon: Pencil, shortcut: 'f2', ...tile } as MenuEntry]
      : []),
    ...(locked
      ? []
      : [
          { value: 'move', label: 'Move to', icon: FolderMove, ...tile } as MenuEntry,
          { value: 'copy', label: 'Copy to', icon: Duplicate, ...tile } as MenuEntry,
        ]),
    {
      value: allPinned ? 'unpin' : 'pin',
      label: allPinned ? 'Unpin' : 'Pin',
      icon: allPinned ? PinOff : Pin,
      ...tile,
    },
    ...(one ? [{ value: 'copy-path', label: 'Copy path', icon: Path, ...tile } as MenuEntry] : []),
    ...(folderOnly && opts.colors
      ? [
          { type: 'label', label: 'Colour' } as MenuEntry,
          {
            value: 'color:',
            label: 'Default',
            group: 'swatches',
            current: current === '',
          } as MenuEntry,
          ...folderColors.map(
            (c) =>
              ({
                value: `color:${c}`,
                label: c[0].toUpperCase() + c.slice(1),
                group: 'swatches',
                color: `var(--color-folder-${c})`,
                current: current === c,
              }) as MenuEntry,
          ),
        ]
      : []),
    ...(locked
      ? []
      : [
          {
            value: 'trash',
            label: 'Move to trash',
            icon: Trash,
            danger: true,
            shortcut: 'delete',
          } as MenuEntry,
        ]),
  ];
}

export function runItemAction(value: string, items: Item[]) {
  const one = items[0];
  if (value.startsWith('color:')) {
    for (const i of items)
      if (i.type === 'folder')
        store.setFolderMeta(i.id, { color: (value.slice(6) || null) as FolderColor | null });
    return;
  }
  switch (value) {
    case 'open':
      return open(one);
    case 'share':
      return ui.shareItem(one);
    case 'download':
      return void download(items);
    case 'rename':
      return isBuiltin(one) ? undefined : ui.rename(one);
    case 'move':
      return items.some(isBuiltin) ? undefined : ui.moveItems(items);
    case 'copy':
      return items.some(isBuiltin) ? undefined : ui.moveItems(items, true);
    case 'pin':
      return setPinned(items, true);
    case 'unpin':
      return setPinned(items, false);
    case 'copy-path':
      return void copyPath(one);
    case 'trash':
      return trashItems(items);
  }
}

/** Opens the system file picker and uploads the chosen files to the current folder. */
export function uploadFiles() {
  pickAndUpload(ui.currentFolderId ?? store.rootId);
}

/** Creates an empty Markdown document in the current folder and opens it. */
export function newDocument() {
  const folderId = ui.currentFolderId ?? store.rootId;
  const res = store.createFile({
    folderId,
    name: store.uniqueName(folderId, 'untitled.md'),
    content: '# Untitled\n',
  });
  if (res.ok) open(res.value);
  else toast.error(res.error);
}
