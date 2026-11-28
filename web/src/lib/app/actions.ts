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
import { loadBlob } from '#lib/store/content.ts';
import { pickAndUpload } from '#lib/store/upload.svelte.ts';
import {
  Copy,
  FilePlus,
  FolderPlus,
  Download,
  Duplicate,
  ExternalLink,
  Move,
  Pencil,
  Pin,
  PinOff,
  Share,
  Trash,
  Upload,
} from '#lib/icons/index.ts';
import { plural } from './format.ts';
import { ui } from './ui.svelte.ts';

let lastTrash: TrashedBatch | null = null;

export function open(item: Item) {
  goto(store.hrefOf(item));
}

export function trashItems(items: Item[]) {
  if (!items.length) return;
  const batch = store.trash(items);
  if (!batch.entries.length) return;
  lastTrash = batch;
  // The confirmation waits for the server, so it can never be followed by an error about the same action.
  void batch.done.then((ok) => {
    if (!ok) {
      if (lastTrash === batch) lastTrash = null;
      return;
    }
    toast(
      items.length === 1
        ? `Moved “${items[0].name}” to trash`
        : `Moved ${plural(items.length, 'item')} to trash`,
      { action: { label: 'Undo', onAction: () => undoTrash(batch) } },
    );
  });
}

/** Restores the last trash action (⌘Z); also the Undo toast. */
export function undoTrash(batch = lastTrash) {
  if (!batch) return;
  const restored = store.restoreTrashed(batch);
  if (batch === lastTrash) lastTrash = null;
  void restored.then((ok) => ok && toast('Restored from trash'));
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

export function moveInto(items: Item[], targetId: string, copy = false) {
  const res = copy ? store.copy(items, targetId) : store.move(items, targetId);
  if (!res.ok) toast.error(res.error);
  else {
    const where = store.folder(targetId)?.name || 'My files';
    void res.done?.then(
      (ok) =>
        ok && toast(`${copy ? 'Copied' : 'Moved'} ${plural(items.length, 'item')} to ${where}`),
    );
  }
  return res.ok;
}

/** The + menu: three tiles. Pass to `Tool menu` and run with `onNew` (FolderCanvas owns the handlers). */
export const newMenu: MenuEntry[] = [
  { value: 'folder', label: 'New folder', icon: FolderPlus, shortcut: 'n', group: 'tiles' },
  { value: 'doc', label: 'New document', icon: FilePlus, group: 'tiles' },
  { value: 'upload', label: 'Upload files', icon: Upload, shortcut: 'u', group: 'tiles' },
];

/**
 * Context/“more” menu for one or more items, as an action grid: tiles for the safe actions, colour swatches for a
 * folder, then rows (Move to trash). Pair with `runItemAction`.
 */
export function itemMenu(items: Item[]): MenuEntry[] {
  const one = items.length === 1 ? items[0] : null;
  const allPinned = items.every((i) => i.pinnedAt);
  const folderOnly = items.length === 1 && items[0].type === 'folder';
  const tile = { group: 'tiles' } as const;
  const current = folderOnly ? ((items[0] as { color?: string }).color ?? '') : null;
  return [
    { type: 'label', label: one ? one.name : plural(items.length, 'item') },
    ...(one ? [{ value: 'open', label: 'Open', icon: ExternalLink, ...tile } as MenuEntry] : []),
    { value: 'share', label: 'Share', icon: Share, disabled: !one, ...tile },
    { value: 'download', label: 'Download', icon: Download, ...tile },
    ...(one
      ? [{ value: 'rename', label: 'Rename', icon: Pencil, shortcut: 'f2', ...tile } as MenuEntry]
      : []),
    { value: 'move', label: 'Move to', icon: Move, ...tile },
    { value: 'copy', label: 'Copy to', icon: Duplicate, ...tile },
    {
      value: allPinned ? 'unpin' : 'pin',
      label: allPinned ? 'Unpin' : 'Pin',
      icon: allPinned ? PinOff : Pin,
      ...tile,
    },
    ...(one ? [{ value: 'copy-path', label: 'Copy path', icon: Copy, ...tile } as MenuEntry] : []),
    ...(folderOnly
      ? [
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
    { value: 'trash', label: 'Move to trash', icon: Trash, danger: true, shortcut: 'delete' },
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
      return ui.rename(one);
    case 'move':
      return ui.moveItems(items);
    case 'copy':
      return ui.moveItems(items, true);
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
