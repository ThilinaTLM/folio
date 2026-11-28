/**
 * Multi-select for listings: click, shift-click range, ctrl/cmd-click toggle, select all, clear.
 * `cursor` is the keyboard position (j/k, arrows); moving it selects that single item.
 */
import { SvelteSet } from 'svelte/reactivity';

export class Selection {
  ids = new SvelteSet<string>();
  cursor = $state<string | null>(null);
  #anchor: string | null = null;

  get count() {
    return this.ids.size;
  }
  has(id: string) {
    return this.ids.has(id);
  }
  clear() {
    this.ids.clear();
    this.cursor = null;
    this.#anchor = null;
  }
  set(id: string) {
    this.ids.clear();
    this.ids.add(id);
    this.cursor = id;
    this.#anchor = id;
  }
  /** Applies the modifier rules for a pointer click on `id`; `order` is the visible order of ids. */
  click(id: string, e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }, order: string[]) {
    if (e.shiftKey && this.#anchor) {
      this.#range(this.#anchor, id, order, e.metaKey || e.ctrlKey);
      this.cursor = id;
    } else if (e.metaKey || e.ctrlKey) {
      if (this.ids.has(id)) this.ids.delete(id);
      else this.ids.add(id);
      this.cursor = id;
      this.#anchor = id;
    } else {
      this.set(id);
    }
  }
  selectAll(order: string[]) {
    order.forEach((id) => this.ids.add(id));
    this.cursor ??= order[0] ?? null;
  }
  /** Moves the cursor to `id`; with `extend` it grows the range from the anchor. */
  moveTo(id: string, order: string[], extend = false) {
    if (extend && this.#anchor) {
      this.#range(this.#anchor, id, order, false);
      this.cursor = id;
    } else this.set(id);
  }
  #range(from: string, to: string, order: string[], additive: boolean) {
    const a = order.indexOf(from);
    const b = order.indexOf(to);
    if (a < 0 || b < 0) return;
    if (!additive) this.ids.clear();
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) this.ids.add(order[i]);
  }
}
