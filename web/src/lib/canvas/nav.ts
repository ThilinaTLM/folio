/** Canvas navigation helpers. Every item lives at `store.hrefOf(item)` (`/files/projects/acme`). */
import { goto } from '$app/navigation';
import { toast } from '@ui-sdk/svelte/toast';
import { ui } from '#lib/app/ui.svelte.ts';
import { store, type Item } from '#lib/mock/index.ts';
import { colorScheme } from '#lib/preferences.ts';
import { wm } from './wm.svelte.ts';

export const openItem = (item: Item) => goto(store.hrefOf(item));

/** The folder behind the windows (the last one visited, or My files). */
export function backdrop() {
  const f = store.folder(wm.folderId);
  return f && !f.deletedAt ? f : store.root;
}

/** Creates an empty Markdown document in the current folder, opens it and starts editing. */
export function newDocument() {
  const folderId = ui.currentFolderId ?? store.rootId;
  const res = store.createFile({ folderId, name: store.uniqueName(folderId, 'untitled.md'), content: '# Untitled\n' });
  if (!res.ok) return void toast.error(res.error);
  void goto(store.hrefOf(res.value) + '?edit');
}

export function toggleTheme() {
  const dark = document.documentElement.style.colorScheme
    ? document.documentElement.style.colorScheme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  colorScheme.set(dark ? 'light' : 'dark', { reason: 'press' });
}
