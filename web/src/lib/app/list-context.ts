import { getContext, setContext } from 'svelte';
import type { Item } from '#lib/mock/index.ts';
import type { Selection } from './selection.svelte.ts';

/** What rows and cards need from the listing that contains them (set by FolderView / result lists). */
export interface ListContext {
  selection: Selection;
  /** Visible order of item ids (for range select). */
  order: () => string[];
  /** Currently selected items. */
  selected: () => Item[];
  renamingId: () => string | null;
  open: (item: Item) => void;
  contextmenu: (e: MouseEvent, item: Item) => void;
  rename: (item: Item, name: string) => void;
  cancelRename: () => void;
  /** Rows can be dragged and folders accept drops. */
  draggable: boolean;
}

const key = Symbol('folio-list');
export const setListContext = (ctx: ListContext) => setContext(key, ctx);
export const getListContext = () => getContext<ListContext>(key);
