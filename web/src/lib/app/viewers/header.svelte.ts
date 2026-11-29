/**
 * Header tools a viewer puts in its window's header (next to the file's mode switch): a device-size switch,
 * a spreadsheet's row/column actions. The host (FileSheet, PublicFile) calls `provideHeader()` and renders the
 * registered snippets where it wants them (the window header, the phone dock, a page bar); a viewer renders
 * `<HeaderTools {tools} />`, which registers while it is mounted. Outside a host it does nothing.
 */
import { getContext, setContext, type Snippet } from 'svelte';

export type ToolSize = 'sm' | 'md';
export type ToolSide = 'right' | 'bottom';
/** A snippet of `Tool`s; the host decides the size and the tooltip side. */
export type ToolsSnippet = Snippet<[ToolSize, ToolSide]>;
export interface HeaderEntry {
  readonly tools: ToolsSnippet;
}

class HeaderSlot {
  entries = $state.raw<HeaderEntry[]>([]);
  add(e: HeaderEntry) {
    this.entries = [...this.entries, e];
  }
  remove(e: HeaderEntry) {
    this.entries = this.entries.filter((x) => x !== e);
  }
}
export type { HeaderSlot };

const KEY = Symbol('folio-header-tools');
export const provideHeader = (): HeaderSlot => setContext(KEY, new HeaderSlot());
export const useHeader = () => getContext<HeaderSlot | undefined>(KEY);

/** The preview width of an HTML page, kept while you switch between preview and split. */
export const preview = $state({ device: 'desktop' as 'desktop' | 'tablet' | 'mobile' });
