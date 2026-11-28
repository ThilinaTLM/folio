/**
 * Item operations shared by menus, the selection bar, shortcuts and the palette.
 * Everything that touches the store and needs feedback (toasts, navigation) lives here,
 * so every entry point behaves the same.
 */
import { goto } from '$app/navigation';
import { toast } from '@ui-sdk/svelte/toast';
import type { MenuEntry } from '#lib/components/index.ts';
import { folderColors } from '#lib/folderColors.ts';
import { store, type FolderColor, type Item } from '#lib/mock/index.ts';
import ArrowRightLeft from '@lucide/svelte/icons/arrow-right-left';
import Copy from '@lucide/svelte/icons/copy';
import CopyPlus from '@lucide/svelte/icons/copy-plus';
import Download from '@lucide/svelte/icons/download';
import ExternalLink from '@lucide/svelte/icons/external-link';
import Palette from '@lucide/svelte/icons/palette';
import Pencil from '@lucide/svelte/icons/pencil';
import Pin from '@lucide/svelte/icons/pin';
import PinOff from '@lucide/svelte/icons/pin-off';
import Share2 from '@lucide/svelte/icons/share-2';
import Terminal from '@lucide/svelte/icons/terminal';
import Trash2 from '@lucide/svelte/icons/trash-2';
import { plural } from './format.ts';
import { ui } from './ui.svelte.ts';

let lastTrashBatch: string | null = null;

export function open(item: Item) {
  goto(store.hrefOf(item));
}

export function trashItems(items: Item[]) {
  if (!items.length) return;
  const batch = store.trash(items);
  lastTrashBatch = batch;
  toast(items.length === 1 ? `Moved “${items[0].name}” to trash` : `Moved ${plural(items.length, 'item')} to trash`, {
    action: { label: 'Undo', onAction: () => undoTrash(batch) },
  });
}

/** Restores the last trash action (⌘Z); also the Undo toast. */
export function undoTrash(batch = lastTrashBatch) {
  if (!batch) return;
  store.restoreBatch(batch);
  if (batch === lastTrashBatch) lastTrashBatch = null;
  toast('Restored from trash');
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
export const pullCommand = (item: Item) =>
  `folio pull ${store.pathOf(item)}${item.type === 'folder' ? ' -r' : ''}`;

export function download(items: Item[]) {
  toast(items.length === 1 ? `Preparing “${items[0].name}”…` : `Preparing a zip of ${plural(items.length, 'item')}…`, {
    description: 'Downloads are not wired up in the mock.',
  });
}

export function setPinned(items: Item[], pinned: boolean) {
  items.forEach((i) => store.setPinned(i, pinned));
  toast(pinned ? 'Pinned' : 'Unpinned');
}

export function moveInto(items: Item[], targetId: string, copy = false) {
  const res = copy ? store.copy(items, targetId) : store.move(items, targetId);
  if (!res.ok) toast.error(res.error);
  else toast(`${copy ? 'Copied' : 'Moved'} ${plural(items.length, 'item')} to ${store.folder(targetId)?.name || 'My files'}`);
  return res.ok;
}

/** Context/“more” menu for one or more items. Pair with `runItemAction`. */
export function itemMenu(items: Item[]): MenuEntry[] {
  const one = items.length === 1 ? items[0] : null;
  const allPinned = items.every((i) => i.pinnedAt);
  const folderOnly = items.length === 1 && items[0].type === 'folder';
  return [
    ...(one ? [{ value: 'open', label: 'Open', icon: ExternalLink } as MenuEntry] : []),
    { value: 'share', label: 'Share…', icon: Share2, disabled: !one },
    { value: 'download', label: 'Download', icon: Download },
    { type: 'separator' },
    ...(one ? [{ value: 'rename', label: 'Rename', icon: Pencil, shortcut: 'f2' } as MenuEntry] : []),
    { value: 'move', label: 'Move to…', icon: ArrowRightLeft },
    { value: 'copy', label: 'Copy to…', icon: CopyPlus },
    { value: allPinned ? 'unpin' : 'pin', label: allPinned ? 'Unpin' : 'Pin', icon: allPinned ? PinOff : Pin },
    ...(folderOnly
      ? [{
          type: 'sub', label: 'Color', icon: Palette,
          items: [{ value: 'color:', label: 'Default' }, ...folderColors.map((c) => ({ value: `color:${c}`, label: c[0].toUpperCase() + c.slice(1) }))],
        } as MenuEntry]
      : []),
    { type: 'separator' },
    ...(one
      ? [
          { value: 'copy-path', label: 'Copy path', icon: Copy },
          { value: 'copy-pull', label: 'Copy folio pull command', icon: Terminal },
          { type: 'separator' } as MenuEntry,
        ]
      : []),
    { value: 'trash', label: 'Move to trash', icon: Trash2, danger: true, shortcut: 'delete' },
  ];
}

export function runItemAction(value: string, items: Item[]) {
  const one = items[0];
  if (value.startsWith('color:')) {
    for (const i of items) if (i.type === 'folder') store.setFolderMeta(i.id, { color: (value.slice(6) || null) as FolderColor | null });
    return;
  }
  switch (value) {
    case 'open': return open(one);
    case 'share': return ui.shareItem(one);
    case 'download': return download(items);
    case 'rename': return ui.rename(one);
    case 'move': return ui.moveItems(items);
    case 'copy': return ui.moveItems(items, true);
    case 'pin': return setPinned(items, true);
    case 'unpin': return setPinned(items, false);
    case 'copy-path': return void copyPath(one);
    case 'copy-pull': return void copyText(pullCommand(one), 'command');
    case 'trash': return trashItems(items);
  }
}

/** Opens the system file picker and adds the chosen files to the current folder (mock: size only). */
export function uploadFiles() {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.onchange = () => {
    const folderId = ui.currentFolderId ?? store.rootId;
    const picked = [...(input.files ?? [])];
    for (const f of picked) {
      const res = store.createFile({ folderId, name: store.uniqueName(folderId, f.name), size: f.size });
      if (!res.ok) toast.error(res.error);
    }
    if (picked.length) toast(`Uploaded ${plural(picked.length, 'file')}`);
  };
  input.click();
}

/** Creates an empty Markdown document in the current folder and opens it. */
export function newDocument() {
  const folderId = ui.currentFolderId ?? store.rootId;
  const res = store.createFile({ folderId, name: store.uniqueName(folderId, 'untitled.md'), content: '# Untitled\n' });
  if (res.ok) open(res.value);
  else toast.error(res.error);
}
