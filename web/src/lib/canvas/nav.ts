/** Canvas navigation helpers. Every item lives at `store.hrefOf(item)` (`/files/projects/acme`). */
import { goto } from '$app/navigation';
import { toast } from '@ui-sdk/svelte/toast';
import { ui } from '#lib/app/ui.svelte.ts';
import { store, type Item } from '#lib/store/index.ts';
import { colorScheme } from '#lib/preferences.ts';
import { wm } from './wm.svelte.ts';

export const openItem = (item: Item) => goto(store.hrefOf(item));

/** The folder behind the windows (the last one visited, or My files). */
export function backdrop() {
  const f = store.folder(wm.folderId);
  return f ?? store.root;
}

/** Creates an empty Markdown document in the current folder, opens it and starts editing. */
const NEW_FILES = {
  markdown: { name: 'untitled.md', content: '# Untitled\n', edit: true },
  sheet: { name: 'untitled.csv', edit: true },
  html: { name: 'untitled.html', edit: true },
  excalidraw: { name: 'untitled.excalidraw', edit: false },
  drawio: { name: 'untitled.drawio', edit: false },
} as const;
export type NewFileKind = keyof typeof NEW_FILES;

/** A new file of a kind, from its template, in the folder on screen; it opens (text kinds ready to edit). */
export function newFile(kind: NewFileKind) {
  const folderId = ui.currentFolderId ?? store.rootId;
  const spec = NEW_FILES[kind];
  const name = store.uniqueName(folderId, spec.name);
  const res =
    'content' in spec
      ? store.createFile({ folderId, name, content: spec.content })
      : store.createFromTemplate(folderId, name);
  if (!res.ok) return void toast.error(res.error);
  void goto(store.hrefOf(res.value) + (spec.edit ? '?edit' : ''));
}

/** A new Markdown document (the most common "new"). */
export const newDocument = () => newFile('markdown');

export function toggleTheme() {
  const dark = document.documentElement.style.colorScheme
    ? document.documentElement.style.colorScheme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  colorScheme.set(dark ? 'light' : 'dark', { reason: 'press' });
}
