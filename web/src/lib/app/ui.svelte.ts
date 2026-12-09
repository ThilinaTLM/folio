/**
 * App-level UI state shared by the shell, flyouts and screens. Open one from anywhere:
 *   ui.newFolder(parentId)   ui.palette = true   ui.moveItems(items)   ui.shareItem(item)
 * Flyouts open at an anchor: pass the element you acted on, or leave it out and `anchorFor` finds the control
 * you just pressed, the node of the item, or the pointer; failing that they open top centre.
 */
import { goto } from '$app/navigation';
import type { FlyoutAnchor } from '#lib/canvas/Flyout.svelte';
import { wm } from '#lib/canvas/wm.svelte.ts';
import { inShowcase } from '#lib/showcase.ts';
import type { Id, Item } from '#lib/store/index.ts';
import { isBuiltin } from '#lib/store/tree.ts';

/** The last thing the user did, to anchor flyouts that have no trigger of their own (palette, keys, menus). */
const acted = { via: 'key' as 'key' | 'pointer', x: 0, y: 0, el: null as Element | null, at: 0 };
/** Surfaces that vanish when the action runs: a flyout can't hang on them. */
const FLEETING = '.prompt, [data-slot="menu-content"], [data-slot="dialog-content"]';

/** Start tracking (once, from the shell). Returns the cleanup. */
export function trackActions(): () => void {
  const down = (e: PointerEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    const el = t?.closest('button, a, [role="button"], .tool') ?? null;
    Object.assign(acted, {
      via: 'pointer',
      x: e.clientX,
      y: e.clientY,
      el: el && !el.closest(FLEETING) ? el : null,
      at: Date.now(),
    });
  };
  const key = () => (acted.via = 'key');
  addEventListener('pointerdown', down, true);
  addEventListener('keydown', key, true);
  return () => {
    removeEventListener('pointerdown', down, true);
    removeEventListener('keydown', key, true);
  };
}

/**
 * Where to open a flyout about `item`: the control just pressed, else the item's node on the graph, else
 * the pointer, else nothing (the flyout opens top centre).
 */
export function anchorFor(item?: Item | null): FlyoutAnchor {
  const pressed = acted.via === 'pointer' && Date.now() - acted.at < 1500;
  if (pressed && acted.el?.isConnected) return acted.el;
  const node = item ? document.querySelector(`[data-node="${item.id}"]`) : null;
  if (node) return node;
  if (pressed) return { x: acted.x, y: acted.y };
  return null;
}

export type GraphLayoutKind = 'radial' | 'tree';
const LAYOUT_KEY = 'folio-graph-layout';
const savedLayout = (): GraphLayoutKind =>
  typeof localStorage !== 'undefined' && !inShowcase && localStorage.getItem(LAYOUT_KEY) === 'tree'
    ? 'tree'
    : 'radial';

class AppUi {
  palette = $state(false);
  /** Mobile sidebar drawer. */
  nav = $state(false);
  /** A folder is being named on the graph (the ghost node under `newFolderParent`). */
  newFolderOpen = $state(false);
  newFolderParent = $state<Id | null>(null);
  moveOpen = $state(false);
  moveTargets = $state<Item[]>([]);
  /** `true` = copy instead of move. */
  moveCopy = $state(false);
  moveAnchor = $state<FlyoutAnchor>(null);
  shareOpen = $state(false);
  shareTarget = $state<Item | null>(null);
  shareAnchor = $state<FlyoutAnchor>(null);
  /** Folder currently shown in the main area; "New" actions default to it. */
  currentFolderId = $state<Id | null>(null);
  /** Item that should enter inline rename (consumed by the listing). */
  renamingId = $state<Id | null>(null);
  /** How the folder graph is drawn: around the folder (radial) or left to right (tree). Remembered. */
  graphLayout = $state<GraphLayoutKind>(savedLayout());

  /** Shortcuts are a window now: `ui.shortcuts = true` (the old dialog flag) opens it. */
  get shortcuts() {
    return false;
  }
  set shortcuts(open: boolean) {
    if (open) void goto('/shortcuts');
  }

  newFolder(parentId: Id | null = this.currentFolderId) {
    this.newFolderParent = parentId;
    this.newFolderOpen = true;
    wm.focusGraph(); // the ghost node lives on the graph
  }
  moveItems(items: Item[], copy = false, anchor?: FlyoutAnchor) {
    if (items.some(isBuiltin)) return;
    this.moveTargets = items;
    this.moveCopy = copy;
    this.moveAnchor = anchor ?? anchorFor(items[0]);
    this.moveOpen = true;
  }
  shareItem(item: Item, anchor?: FlyoutAnchor) {
    this.shareTarget = item;
    this.shareAnchor = anchor ?? anchorFor(item);
    this.shareOpen = true;
  }
  rename(item: Item) {
    if (isBuiltin(item)) return;
    this.renamingId = item.id;
  }
  setGraphLayout(kind: GraphLayoutKind) {
    this.graphLayout = kind;
    if (typeof localStorage !== 'undefined' && !inShowcase) localStorage.setItem(LAYOUT_KEY, kind);
  }
}

export const ui = new AppUi();
