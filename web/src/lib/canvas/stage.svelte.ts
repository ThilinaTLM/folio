/**
 * The canvas stage: content fills the window and controls float above it in "islands".
 * An island sits in one of six slots and only exists while its screen needs it:
 *
 *   tl ─────────── tc (prompt) ─────────── tr
 *   │                                       │
 *   │               content                 │
 *   │                                       ┃ dock
 *   bl ──────────────────────────────────── br
 *
 * Screens place islands with `<Island at="br">…</Island>` (Island.svelte). Several islands in one slot stack
 * by `order`, nearest the edge first: in a column in tl/tr/bl, in a row (bottom-aligned) in br, so the
 * vertical dock (order 0) stands in the corner with smaller bars (zoom, minimised windows) beside it.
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

/** Tooltips open away from the edge their island sits on (the bottom-right dock is a column: to the left). */
export const tipSide = (slot: Slot): 'top' | 'bottom' | 'left' =>
  slot === 'br' ? 'left' : slot[0] === 'b' ? 'top' : 'bottom';
