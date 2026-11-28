/** Drag items onto a folder (row, card or tree) to move them. HTML5 DnD, one shared state. */
import type { Folder, Item } from '#lib/mock/index.ts';
import { moveInto } from './actions.ts';

export const dnd = $state<{ items: Item[]; over: string | null }>({ items: [], over: null });

export function dragStart(e: DragEvent, items: Item[]) {
  dnd.items = items;
  e.dataTransfer?.setData('text/plain', items.map((i) => i.name).join('\n'));
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copyMove';
}

export function dragOver(e: DragEvent, folder: Folder) {
  if (!dnd.items.length || dnd.items.some((i) => i.id === folder.id)) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
  dnd.over = folder.id;
}

export function dragLeave(folder: Folder) {
  if (dnd.over === folder.id) dnd.over = null;
}

export function drop(e: DragEvent, folder: Folder) {
  if (!dnd.items.length) return;
  e.preventDefault();
  const items = dnd.items;
  dragEnd();
  moveInto(items, folder.id, e.altKey);
}

export function dragEnd() {
  dnd.items = [];
  dnd.over = null;
}
