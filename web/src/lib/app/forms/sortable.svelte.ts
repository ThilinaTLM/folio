/**
 * Drag-to-reorder for a vertical list, with a keyboard path.
 *
 * ui-sdk's `createReorder` (core.md#reordering) only works inside a ui-sdk part definition, so a plain
 * list like an options editor cannot use it. This is the small native-DnD equivalent:
 *   - a handle button arms the row (`draggable` is only true while armed, so text fields keep selecting text),
 *   - the handle also moves the row with ArrowUp / ArrowDown,
 *   - `data-sort-over` marks the row the drag would land on (style it as an insertion line).
 */
import { tick } from 'svelte';

export class Sortable {
  armed = $state<number | null>(null);
  from = $state<number | null>(null);
  over = $state<number | null>(null);

  constructor(
    private group: string,
    private move: (from: number, to: number) => void,
  ) {}

  /** Spread on the row element. */
  row(i: number) {
    return {
      draggable: this.armed === i,
      'data-sort-over': this.over === i && this.from !== null && this.from !== i ? (this.from < i ? 'after' : 'before') : undefined,
      'data-sort-dragging': this.from === i ? '' : undefined,
      ondragstart: (e: DragEvent) => {
        this.from = i;
        e.dataTransfer?.setData('text/plain', String(i));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
      },
      ondragover: (e: DragEvent) => {
        if (this.from === null) return;
        e.preventDefault();
        this.over = i;
      },
      ondrop: (e: DragEvent) => {
        e.preventDefault();
        if (this.from !== null && this.from !== i) this.move(this.from, i);
        this.end();
      },
      ondragend: () => this.end(),
    };
  }

  /** Spread on the handle button. */
  handle(i: number, count: number) {
    return {
      'data-sort-handle': `${this.group}:${i}`,
      onpointerdown: () => (this.armed = i),
      onpointerup: () => (this.armed = null),
      onkeydown: async (e: KeyboardEvent) => {
        const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1;
        if (to < 0 || to >= count) return;
        e.preventDefault();
        this.move(i, to);
        await tick();
        document.querySelector<HTMLElement>(`[data-sort-handle="${this.group}:${to}"]`)?.focus();
      },
    };
  }

  end() {
    this.armed = this.from = this.over = null;
  }
}

/** Moves `list[from]` to index `to`, in place. */
export function moveItem<T>(list: T[], from: number, to: number) {
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
}
