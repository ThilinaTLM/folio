/**
 * The canvas stage: content fills the window and controls sit above it in "islands", tabs on its edges.
 * An island sits in one of five slots (four corners and the top centre) and only exists while its screen needs it:
 *
 *   ┏ tl: home ─────────── tc: prompt ─────── tr: places + account ┓
 *   │                                                        │
 *   │                        content                         │
 *   ┃ dock                                                   │
 *   ┗ bl ──────────────────────────────────────────────── br ┛
 *
 * Screens place islands with `<Island at="bl">…</Island>` (Island.svelte). Several islands in one slot stack
 * by `order`, nearest the corner first: down the side edge in tl/tr, along the bottom edge in bl/br, so the
 * vertical dock (order 0) stands in the bottom-left corner with smaller bars (notes, README) beside it.
 * Islands are flush with the edges they touch (Stage.svelte); only their canvas-facing corners are rounded.
 * `stage.hush()` fades the islands while the user reads (scrolls); any pointer movement brings them back.
 */
import type { Snippet } from 'svelte';

export type Slot = 'tl' | 'tc' | 'tr' | 'bl' | 'br';
export const slots: Slot[] = ['tl', 'tc', 'tr', 'bl', 'br'];

export interface IslandEntry {
  key: symbol;
  id: string;
  slot: Slot;
  order: number;
  /** Stays visible while the stage is hushed (the prompt, unsaved changes). */
  steady: boolean;
  render: Snippet;
}

class Stage {
  entries = $state<IslandEntry[]>([]);
  quiet = $state(false);
  place(entry: Omit<IslandEntry, 'key'>): () => void {
    const key = Symbol(entry.id);
    this.entries = [...this.entries, { ...entry, key }];
    return () => {
      this.entries = this.entries.filter((e) => e.key !== key);
    };
  }
  at(slot: Slot): IslandEntry[] {
    return this.entries.filter((e) => e.slot === slot).sort((a, b) => a.order - b.order);
  }
  hush() {
    this.quiet = true;
  }
  wake() {
    if (this.quiet) this.quiet = false;
  }
}

export const stage = new Stage();

/** Tooltips open away from the edge their island sits on (the bottom-left dock is a column: to the right). */
export const tipSide = (slot: Slot): 'top' | 'bottom' | 'right' =>
  slot === 'bl' ? 'right' : slot[0] === 'b' ? 'top' : 'bottom';
