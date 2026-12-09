<!--
  The folder graph: the canvas content for a folder (layouts in graph.ts: radial or tree). Nodes are files and
  folders, edges are parent → child links. Click a folder to travel (the camera glides, nodes move to their new
  places), click a file to open it, ⇧/⌘-click to select. A folder's count bubble expands it in place (peek).
  Hovering a node lights its path to the centre and quiets the rest.
  Drag a node (or the selection) onto a folder to move it there (`onmove`): the path, a sibling, a peeked folder or
  a child folder. Holding over a closed folder peeks into it; near the window's edge the view scrolls; Esc cancels.
  Right click (menu key, Shift+F10) a node or the background for its menu (`onmenu`).
  Keys: ← parent · → expand / first child · ↑ ↓ along the column (around the ring) · enter open · space select ·
  f2 rename. Wheel zooms around the pointer, drag the background to pan (Shift + wheel pans vertically); `camera`
  reports when the view was moved.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { fade, scale as pop } from 'svelte/transition';
  import { Link, Pin } from '#lib/icons/index.ts';
  import {
    createTooltipController,
    Tooltip,
    TooltipContent,
    TooltipTrigger,
    type TooltipContentState,
  } from '@ui-sdk/svelte/tooltip';
  import type { Snippet } from 'svelte';
  import { Icon } from '#lib/components/index.ts';
  import ItemIcon from '#lib/app/ItemIcon.svelte';
  import { formatSize, kindName, plural, relativeTime } from '#lib/app/format.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { store, type Folder, type Id, type Item } from '#lib/store/index.ts';
  import { isBuiltin } from '#lib/store/tree.ts';
  import InlineName from './InlineName.svelte';
  import {
    FOCUS_H,
    layoutGraph,
    METRICS,
    NODE_W,
    pathToFocus,
    type GraphLayoutKind,
    type GraphNode,
  } from './graph.ts';

  let {
    focus,
    selected = $bindable([]),
    cursor = $bindable(null),
    camera = $bindable({ moved: false, scale: 1 }),
    onopen,
    onmenu,
    ghost,
    dim = false,
    open = null,
    layout = 'radial',
    onmove,
  }: {
    focus: Folder;
    selected?: Id[];
    cursor?: Id | null;
    camera?: { moved: boolean; scale: number };
    onopen: (item: Item) => void;
    /** Right click (or the menu key / Shift+F10) on a node, or on the background (`item` null). */
    onmenu?: (event: MouseEvent, item: Item | null) => void;
    /** Rendered as the last node of the children column (the "new" affordance). */
    ghost?: Snippet;
    /** Behind a sheet: no interaction, no recentring on resize. */
    dim?: boolean;
    /** The file open in a sheet over the graph: marked, and the node its sheet morphs from. */
    open?: Id | null;
    layout?: GraphLayoutKind;
    /** Drag and drop: move `items` into the folder `targetId`. Without it nodes don't drag. */
    onmove?: (items: Item[], targetId: Id) => void;
  } = $props();

  // ---- layout ---------------------------------------------------------------------------------
  let expanded = $state<Id[]>([]);
  /** Folders whose "+N more" was opened. */
  let showAll = $state<Id[]>([]);
  const childrenOf = (id: Id) => {
    const l = store.list(id);
    return [...l.pinned, ...l.folders, ...l.files];
  };
  const g = $derived(
    layoutGraph(
      layout,
      { rootId: store.rootId, children: childrenOf, ancestors: (f) => store.ancestors(f) },
      focus,
      { expanded: new Set(expanded), showAll: new Set(showAll) },
    ),
  );
  const ghostAt = $derived(g.ghost);

  // Travelling resets peeks, the selection and the cursor.
  $effect(() => {
    void focus.id;
    untrack(() => {
      expanded = [];
      showAll = [];
      selected = [];
      cursor = focus.id;
    });
  });

  // ---- camera ---------------------------------------------------------------------------------
  let vw = $state(0);
  let vh = $state(0);
  let tx = $state(0);
  let ty = $state(0);
  let s = $state(1);
  let gliding = $state(false);
  let viewport = $state<HTMLDivElement>();

  /**
   * Frames the layout's `frame` (radial: the focus with its rings, peeks and parent; tree: the focus, its parent
   * and everything to the right, plus ancestors while they fit). Too big to fit: centred on the focus.
   */
  export function recenter(animate = true) {
    if (!vw || !vh) return;
    const narrow = vw < 640;
    const pad = { t: 88, b: 96, l: narrow ? 16 : 72, r: narrow ? 16 : 40 };
    const aw = vw - pad.l - pad.r;
    const ah = vh - pad.t - pad.b;
    let { minX, maxX, minY, maxY } = g.frame;
    let least = 0.6;
    if (g.kind === 'tree') {
      // Start at the parent when it fits (at the smallest auto zoom), else at the focus; add ancestors while they fit.
      least = 0.75;
      const width = (from: number) => maxX - from * (NODE_W + 80) + NODE_W / 2;
      let start = Math.max(0, g.focusDepth - 1);
      if (width(start) * least > aw) start = g.focusDepth;
      while (start > 0 && width(start - 1) <= aw) start--;
      const framed = g.nodes.filter((n) => n.depth >= start);
      minX = start * (NODE_W + 80) - NODE_W / 2;
      minY = Math.min(...framed.map((n) => n.y), ghostAt.y) - FOCUS_H / 2;
      maxY = Math.max(...framed.map((n) => n.y), ghostAt.y) + FOCUS_H / 2;
    }
    const fw = maxX - minX;
    const fh = maxY - minY;
    const sc = Math.min(1, Math.max(least, Math.min(aw / fw, ah / fh)));
    const f = g.byId.get(focus.id)!;
    gliding = animate;
    s = sc;
    const centreX = g.kind === 'tree' ? pad.l - minX * sc : pad.l + aw / 2 - f.x * sc;
    tx = fw * sc <= aw ? pad.l + (aw - fw * sc) / 2 - minX * sc : centreX;
    ty = fh * sc <= ah ? pad.t + (ah - fh * sc) / 2 - minY * sc : pad.t + ah / 2 - f.y * sc;
    camera = { moved: false, scale: sc };
  }

  // Frame on arrival (and on resize); re-frame after a peek unless the user moved the view.
  let framed = false;
  $effect(() => {
    void focus.id;
    if (!vw || !vh) return;
    untrack(() => {
      recenter(framed);
      framed = true;
    });
  });
  $effect(() => {
    void expanded.length;
    void g.nodes.length;
    untrack(() => framed && !camera.moved && recenter(true));
  });
  // A layout switch always re-frames.
  $effect(() => {
    void layout;
    untrack(() => framed && recenter(true));
  });

  export function zoomBy(f: number, cx = vw / 2, cy = vh / 2) {
    const ns = Math.min(2, Math.max(0.4, s * f));
    tx = cx - ((cx - tx) * ns) / s;
    ty = cy - ((cy - ty) * ns) / s;
    s = ns;
    camera = { moved: true, scale: ns };
  }

  let drag = $state<{ x: number; y: number; tx: number; ty: number; id: number } | null>(null);
  // Touch: two fingers pinch-zoom (and pan with their midpoint); a long press on a node selects it and opens its menu.
  const touches = new Map<number, { x: number; y: number }>();
  let pinch: { d: number; cx: number; cy: number } | null = null;
  let press: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null =
    null;
  let suppressClick = false;
  const LONG_PRESS_MS = 500;
  const pinchOf = () => {
    const [a, b] = [...touches.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  };
  const clearPress = () => {
    if (press) clearTimeout(press.timer);
    press = null;
  };
  function touchDown(e: PointerEvent): boolean {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      clearPress();
      drag = null;
      pinch = pinchOf();
      gliding = false;
      return true;
    }
    const nodeEl = (e.target as Element).closest<HTMLElement>('.node');
    const id = nodeEl?.dataset.node;
    const n = id ? g.byId.get(id) : undefined;
    if (n && onmenu && touches.size === 1 && !(e.target as Element).closest('.renaming, input')) {
      const at = { x: e.clientX, y: e.clientY };
      press = {
        id: e.pointerId,
        ...at,
        timer: setTimeout(() => {
          press = null;
          suppressClick = true;
          cursor = n.item.id;
          if (n.role === 'child') selected = [n.item.id];
          onmenu(
            new MouseEvent('contextmenu', {
              clientX: at.x,
              clientY: at.y,
              bubbles: true,
              cancelable: true,
            }),
            n.item,
          );
        }, LONG_PRESS_MS),
      };
    }
    return false;
  }
  function touchMove(e: PointerEvent): boolean {
    if (!touches.has(e.pointerId)) return false;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (
      press &&
      press.id === e.pointerId &&
      Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8
    )
      clearPress();
    if (pinch && touches.size >= 2) {
      const r = viewport!.getBoundingClientRect();
      const next = pinchOf();
      zoomBy(next.d / pinch.d, next.cx - r.left, next.cy - r.top);
      tx += next.cx - pinch.cx;
      ty += next.cy - pinch.cy;
      pinch = next;
      return true;
    }
    return false;
  }
  function touchUp(e: PointerEvent) {
    touches.delete(e.pointerId);
    if (press?.id === e.pointerId) clearPress();
    if (touches.size < 2) pinch = null;
  }

  function onpointerdown(e: PointerEvent) {
    if (e.pointerType === 'touch' && touchDown(e)) return;
    const t = e.target as Element;
    const nodeEl = t.closest<HTMLElement>('.node');
    if (nodeEl && e.pointerType !== 'touch' && e.button === 0 && onmove)
      return grab(e, nodeEl.dataset.node, t);
    if (t.closest('.node, .ghost, .more') || e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, tx, ty, id: e.pointerId };
    try {
      viewport?.setPointerCapture(e.pointerId);
    } catch {
      /* a synthetic or already finished pointer */
    }
    gliding = false;
  }
  function onpointermove(e: PointerEvent) {
    if (carry && e.pointerId === carry.pointerId) return carryMove(e);
    if (e.pointerType === 'touch' && touchMove(e)) return;
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!camera.moved && Math.hypot(dx, dy) < 4) return;
    tx = drag.tx + dx;
    ty = drag.ty + dy;
    if (!camera.moved) camera = { moved: true, scale: s };
  }
  function onpointerup(e: PointerEvent) {
    if (carry && e.pointerId === carry.pointerId) return drop(e.type === 'pointerup');
    if (e.pointerType === 'touch') touchUp(e);
    if (drag?.id !== e.pointerId) return;
    drag = null;
    if (!camera.moved) selected = []; // a plain click on the background clears the selection
  }
  $effect(() => {
    const el = viewport;
    if (!el) return;
    // Wheel zooms around the pointer; Shift + wheel pans vertically; sideways deltas (tilt wheel, trackpad) pan.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      gliding = false;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vh : 1; // lines / pages → pixels
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      if (e.shiftKey) {
        // some browsers turn Shift + wheel into a horizontal delta
        ty -= dy || dx;
      } else {
        tx -= dx;
        if (dy) {
          const r = el.getBoundingClientRect();
          // pinch gestures arrive as ctrl + small deltas: zoom them faster
          zoomBy(
            Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015)),
            e.clientX - r.left,
            e.clientY - r.top,
          );
        }
      }
      camera = { moved: true, scale: s };
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  // ---- drag and drop --------------------------------------------------------------------------
  /** What's being carried: armed on press, `on` once the pointer has moved far enough to be a drag. */
  let carry = $state<{
    pointerId: number;
    x0: number;
    y0: number;
    x: number;
    y: number;
    on: boolean;
    ids: Id[];
    over: Id | null;
    ok: boolean;
  } | null>(null);
  let spring: ReturnType<typeof setTimeout> | undefined;
  let pan = { vx: 0, vy: 0, raf: 0 };
  const carried = $derived(
    carry?.on ? carry.ids.map((id) => store.item(id)).filter((i): i is Item => !!i) : [],
  );
  const movable = (n: GraphNode) =>
    (n.role === 'child' || n.role === 'sibling') &&
    n.item.id !== store.rootId &&
    !isBuiltin(n.item);

  function grab(e: PointerEvent, id: string | undefined, t: Element) {
    const n = id ? g.byId.get(id) : undefined;
    if (!n || !movable(n) || t.closest('.renaming, input, .bubble')) return;
    carry = {
      pointerId: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      x: e.clientX,
      y: e.clientY,
      on: false,
      ids: [n.item.id],
      over: null,
      ok: false,
    };
  }
  /** Can the carried items go into `targetId`? A folder, not one of them, not inside one, not where they are. */
  function accepts(targetId: Id): boolean {
    if (!carry) return false;
    const t = g.byId.get(targetId);
    if (!t || t.item.type !== 'folder' || carry.ids.includes(targetId)) return false;
    if (store.ancestors(t.item).some((a) => carry!.ids.includes(a.id))) return false;
    return !carry.ids.every((id) => {
      const it = store.item(id);
      return it && store.parentId(it) === targetId;
    });
  }
  function aim(x: number, y: number) {
    if (!carry) return;
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-node]');
    const over = el?.dataset.node ?? null;
    if (over === carry.over) return;
    clearTimeout(spring);
    carry.over = over;
    carry.ok = !!over && accepts(over);
    hoverId = carry.ok ? over : null;
    // holding over a closed folder peeks into it
    const n = over ? g.byId.get(over) : undefined;
    if (carry.ok && n?.role === 'child' && !expanded.includes(n.item.id) && store.count(n.item.id))
      spring = setTimeout(() => carry?.over === n.item.id && toggleExpand(n.item.id, true), 700);
  }
  function carryMove(e: PointerEvent) {
    if (!carry) return;
    carry.x = e.clientX;
    carry.y = e.clientY;
    if (!carry.on) {
      if (Math.hypot(e.clientX - carry.x0, e.clientY - carry.y0) < 6) return;
      const id = carry.ids[0];
      // a selected node carries the whole selection
      const sel = selected.filter((s) => {
        const n = g.byId.get(s);
        return n && movable(n);
      });
      carry.ids = sel.includes(id) ? sel : [id];
      carry.on = true;
      hoverId = null;
      try {
        viewport?.setPointerCapture(e.pointerId);
      } catch {
        /* already gone */
      }
    }
    aim(e.clientX, e.clientY);
    // near an edge, the view scrolls
    const r = viewport!.getBoundingClientRect();
    const EDGE = 56;
    const speed = (d: number) => (d < EDGE ? ((EDGE - d) / EDGE) * 14 : 0);
    pan.vx = speed(e.clientX - r.left) - speed(r.right - e.clientX);
    pan.vy = speed(e.clientY - r.top) - speed(r.bottom - e.clientY);
    if ((pan.vx || pan.vy) && !pan.raf) pan.raf = requestAnimationFrame(scroll);
  }
  function scroll() {
    pan.raf = 0;
    if (!carry?.on || (!pan.vx && !pan.vy)) return;
    gliding = false;
    tx += pan.vx;
    ty += pan.vy;
    if (!camera.moved) camera = { moved: true, scale: s };
    carry.over = '\u0000'; // re-aim: what's under the pointer changed
    aim(carry.x, carry.y);
    pan.raf = requestAnimationFrame(scroll);
  }
  function drop(commit: boolean) {
    const c = carry;
    carry = null;
    clearTimeout(spring);
    cancelAnimationFrame(pan.raf);
    pan = { vx: 0, vy: 0, raf: 0 };
    hoverId = null;
    if (!c?.on) return;
    // the click that ends a drag is not an "open"
    suppressClick = true;
    setTimeout(() => (suppressClick = false));
    if (commit && c.ok && c.over) {
      const items = c.ids.map((id) => store.item(id)).filter((i): i is Item => !!i);
      selected = selected.filter((id) => !c.ids.includes(id));
      onmove?.(items, c.over);
    }
  }
  $effect(() => {
    if (!carry?.on) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      drop(false);
    };
    addEventListener('keydown', esc, true);
    return () => removeEventListener('keydown', esc, true);
  });

  // ---- hover: the path to the centre ----------------------------------------------------------
  let hoverId = $state<Id | null>(null);
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  const lit = $derived(hoverId && g.byId.has(hoverId) ? pathToFocus(g, hoverId, focus.id) : null);
  function hover(id: Id | null, e: PointerEvent) {
    if (e.pointerType === 'touch' || carry?.on) return;
    clearTimeout(hoverTimer);
    // a short pause either way, so sweeping across the ring doesn't flicker
    hoverTimer = setTimeout(() => (hoverId = id), id && !hoverId ? 140 : 90);
  }

  // ---- nodes ----------------------------------------------------------------------------------
  const isSel = (id: Id) => selected.includes(id);
  function toggleSel(n: GraphNode) {
    if (n.role !== 'child') return;
    selected = isSel(n.item.id)
      ? selected.filter((x) => x !== n.item.id)
      : [...selected, n.item.id];
  }
  function toggleExpand(id: Id, open = !expanded.includes(id)) {
    expanded = open ? [...expanded, id] : expanded.filter((x) => x !== id);
  }
  function activate(n: GraphNode, e?: MouseEvent) {
    cursor = n.item.id;
    if (suppressClick) {
      suppressClick = false; // the click that ends a long press is not an "open"
      return;
    }
    if (e && (e.shiftKey || e.metaKey || e.ctrlKey)) return toggleSel(n);
    if (n.role === 'focus') return;
    onopen(n.item);
  }

  function focusNode(id: Id | null | undefined) {
    if (!id) return;
    cursor = id;
    queueMicrotask(() =>
      viewport
        ?.querySelector<HTMLElement>(`[data-node="${id}"] .main`)
        ?.focus({ preventScroll: true }),
    );
    const n = g.byId.get(id);
    if (n) {
      // keep the cursor on screen
      const sx = n.x * s + tx;
      const sy = n.y * s + ty;
      if (sx < 80 || sx > vw - 80 || sy < 96 || sy > vh - 104) {
        gliding = true;
        tx += vw / 2 - sx;
        ty += vh / 2 - sy;
      }
    }
  }
  /** ↑ ↓ neighbours: the tree's column, or (radial) the nodes that share the parent, in ring order. */
  function column(n: GraphNode) {
    if (g.kind === 'tree')
      return g.nodes.filter((m) => m.depth === n.depth).sort((a, b) => a.y - b.y);
    return g.nodes
      .filter((m) => m.parentId === n.parentId && m.role !== 'ancestor')
      .sort((a, b) => a.order - b.order);
  }
  /** Keyboard travel; FolderCanvas routes the arrow, enter, space, f2 and escape shortcuts here. */
  export function handleKey(e: KeyboardEvent) {
    const n = (cursor && g.byId.get(cursor)) || g.byId.get(focus.id);
    if (!n) return;
    const kids = g.nodes
      .filter((m) => m.parentId === n.item.id && m.role !== 'sibling' && m.role !== 'ancestor')
      .sort((a, b) => (g.kind === 'tree' ? a.y - b.y : a.order - b.order));
    switch (e.key) {
      case 'ArrowRight':
        if (n.item.type !== 'folder') return;
        e.preventDefault();
        if (n.role === 'child' && !expanded.includes(n.item.id) && store.count(n.item.id))
          return toggleExpand(n.item.id, true);
        if (n.role === 'ancestor')
          return focusNode(
            g.nodes.find((m) => m.parentId === n.item.id && m.role !== 'sibling')?.item.id,
          );
        return focusNode(kids[0]?.item.id);
      case 'ArrowLeft':
        e.preventDefault();
        if (n.role === 'child' && expanded.includes(n.item.id))
          return toggleExpand(n.item.id, false);
        return focusNode(n.parentId);
      case 'ArrowDown':
      case 'ArrowUp': {
        e.preventDefault();
        const col = column(n);
        const i = col.findIndex((m) => m.item.id === n.item.id) + (e.key === 'ArrowDown' ? 1 : -1);
        if (col[i]) focusNode(col[i].item.id);
        if (e.shiftKey && col[i]) toggleSel(col[i]);
        return;
      }
      case 'Enter':
        e.preventDefault();
        return n.role === 'focus' ? undefined : onopen(n.item);
      case ' ':
      case 'Spacebar':
        e.preventDefault();
        return toggleSel(n);
      case 'F2':
        if (n.role === 'child' || n.role === 'focus') (e.preventDefault(), ui.rename(n.item));
        return;
      case 'Escape':
        if (selected.length) (e.preventDefault(), (selected = []));
        return;
    }
  }

  // Inline rename (F2 / menu → ui.renamingId): InlineName on the node. Returns the error to show, if any.
  function rename(item: Item, name: string): string | undefined {
    const res = store.rename(item, name);
    if (!res.ok) return res.error;
    ui.renamingId = null;
    if (item.id === focus.id) onopen(store.item(item.id) ?? item); // the URL follows the new name
  }

  // Naming a new folder puts a ghost node at the end of the column: bring it into view.
  $effect(() => {
    if (ui.newFolderOpen && ghost)
      untrack(() => {
        const sx = ghostAt.x * s + tx;
        const sy = ghostAt.y * s + ty;
        if (sx < 40 || sx > vw - NODE_W * s - 40 || sy < 96 || sy > vh - 120) {
          gliding = true;
          tx += vw / 2 - NODE_W * s * 0.5 - sx;
          ty += vh / 2 - sy;
          camera = { moved: true, scale: s };
        }
      });
  });

  const tip = createTooltipController<Id>();
  const edgeColor = (id: Id) => {
    const f = store.folder(id);
    return f?.color ? `var(--color-folder-${f.color})` : 'var(--color-folder)';
  };
  /** Node sizes for the layout on screen (graph.ts METRICS). */
  const M = $derived(METRICS[g.kind]);
  /** Top left of a node: the tree's row, or (radial) the column whose tile is centred on the node's point. */
  const corner = (p: { x: number; y: number }, focus = false) => {
    const w = focus ? M.focusW : M.w;
    if (g.kind === 'tree') return { x: p.x - w / 2, y: p.y - (focus ? M.focusH : M.h) / 2 };
    return { x: p.x - w / 2, y: p.y - (focus ? M.focusTile : M.tile) / 2 };
  };
  const marks = (item: Item) => ({
    pinned: !!item.pinnedAt,
    shared: store.sharesOf(item.id).length > 0,
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="viewport"
  bind:this={viewport}
  bind:clientWidth={vw}
  bind:clientHeight={vh}
  data-dragging={drag || carry?.on ? '' : undefined}
  data-tracing={lit ? '' : undefined}
  data-layout={g.kind}
  inert={dim}
  style:--node-w="{M.w}px"
  style:--node-h="{M.h}px"
  style:--tile="{M.tile}px"
  style:--focus-w="{M.focusW}px"
  style:--focus-h="{M.focusH}px"
  style:--focus-tile="{M.focusTile}px"
  {onpointerdown}
  oncontextmenu={(e) => {
    if (!onmenu || (e.target as Element).closest('.renaming, input')) return;
    // A touch long press is handled by the pointer code above (the browser's own event is not sent everywhere).
    if ((e as unknown as PointerEvent).pointerType === 'touch') return void e.preventDefault();
    const id = (e.target as Element).closest<HTMLElement>('.node')?.dataset.node;
    const item = id ? g.byId.get(id)?.item : null;
    if (item) cursor = item.id;
    onmenu(e, item ?? null);
  }}
  {onpointermove}
  {onpointerup}
  onpointercancel={onpointerup}
>
  <div
    class="world"
    data-glide={gliding ? '' : undefined}
    style:transform="translate({tx}px, {ty}px) scale({s})"
    ontransitionend={() => (gliding = false)}
  >
    <svg class="edges" aria-hidden="true">
      {#each g.edges as e (e.from + '>' + e.to)}
        <path
          data-role={e.role}
          data-far={e.far ? '' : undefined}
          data-lit={lit?.has(e.from) && lit.has(e.to) ? '' : undefined}
          style:d={`path("${e.d}")`}
          style:stroke={edgeColor(e.from)}
          in:fade={{ duration: 200 }}
        />
      {/each}
    </svg>

    <div
      role="group"
      aria-label="Folder graph of {focus.id === store.rootId ? 'My files' : focus.name}"
    >
      {#each g.nodes as n (n.item.id)}
        {@const at = corner(n, n.role === 'focus')}
        {@const m = marks(n.item)}
        {@const iconSize = n.role === 'focus' ? M.focusIcon : M.icon}
        {@const count = n.item.type === 'folder' ? store.count(n.item.id) : 0}
        <div
          class="node"
          data-node={n.item.id}
          data-role={n.role}
          data-type={n.item.type}
          data-selected={isSel(n.item.id) ? '' : undefined}
          data-open={open === n.item.id ? '' : undefined}
          data-side={n.side}
          data-lit={lit?.has(n.item.id) ? '' : undefined}
          data-carried={carry?.on && carry.ids.includes(n.item.id) ? '' : undefined}
          data-drop={carry?.on && carry.over === n.item.id ? (carry.ok ? 'ok' : 'no') : undefined}
          style:translate="{at.x}px {at.y}px"
          onpointerenter={(e) => hover(n.item.id, e)}
          onpointerleave={(e) => hover(null, e)}
          style:--edge={n.item.type === 'folder' ? edgeColor(n.item.id) : undefined}
          in:pop={{ start: 0.85, duration: 220 }}
          out:fade={{ duration: 120 }}
        >
          {#if ui.renamingId === n.item.id}
            <div class="main renaming">
              <span class="tile" data-shape={n.item.type}
                ><ItemIcon item={n.item} size={iconSize} /></span
              >
              <InlineName
                value={n.item.name}
                select="stem"
                label="New name"
                onsubmit={(name) => rename(n.item, name)}
                oncancel={() => (ui.renamingId = null)}
              />
            </div>
          {:else}
            <TooltipTrigger controller={tip} payload={n.item.id}>
              {#snippet render({ props })}
                <button
                  {...props}
                  type="button"
                  class="main"
                  tabindex={cursor === n.item.id ? 0 : -1}
                  aria-label={n.item.id === store.rootId ? 'My files' : n.item.name}
                  aria-current={n.role === 'focus' ? 'page' : undefined}
                  aria-pressed={n.role === 'child' ? isSel(n.item.id) : undefined}
                  onclick={(e) => activate(n, e)}
                  onfocus={() => ((cursor = n.item.id), store.prefetch(n.item))}
                  onmouseenter={() => store.hover(n.item)}
                  onmouseleave={() => store.hover(null)}
                >
                  <span class="tile" data-shape={n.item.type}>
                    <ItemIcon item={n.item} size={iconSize} />
                    {#if (m.pinned || m.shared) && n.role !== 'ancestor'}
                      <span class="marks">
                        {#if m.pinned}<Icon icon={Pin} size="sm" />{/if}
                        {#if m.shared}<Icon icon={Link} size="sm" />{/if}
                      </span>
                    {/if}
                  </span>
                  <span class="name">{n.item.id === store.rootId ? 'My files' : n.item.name}</span>
                </button>
              {/snippet}
            </TooltipTrigger>
          {/if}
          {#if n.role === 'child' && n.item.type === 'folder' && count}
            <button
              type="button"
              class="bubble"
              tabindex="-1"
              aria-label="{expanded.includes(n.item.id) ? 'Collapse' : 'Peek into'} {n.item.name}"
              aria-expanded={expanded.includes(n.item.id)}
              onclick={() => toggleExpand(n.item.id)}>{count}</button
            >
          {/if}
        </div>
      {/each}
    </div>

    {#each g.more as m (m.parentId)}
      {@const at = corner(m)}
      <button
        type="button"
        class="more"
        aria-label="Show {m.count} more"
        style:translate="{at.x}px {at.y}px"
        onclick={() => (showAll = [...showAll, m.parentId])}
        in:pop={{ start: 0.85, duration: 220 }}
      >
        <span class="tile">+{m.count}</span>
        <span class="name">more</span>
      </button>
    {/each}

    {#if ghost}
      {@const at = corner(ghostAt)}
      <div class="ghost" style:translate="{at.x}px {at.y}px">
        {@render ghost()}
      </div>
    {/if}
  </div>
</div>

{#if carry?.on && carried.length}
  {@const target = carry.ok && carry.over ? store.item(carry.over) : undefined}
  <div class="carry" style:translate="{carry.x + 14}px {carry.y + 12}px" aria-hidden="true">
    <span class="carry-what">
      <ItemIcon item={carried[0]} size={20} />
      <span class="name"
        >{carried.length > 1 ? plural(carried.length, 'item') : carried[0].name}</span
      >
    </span>
    {#if target}
      <span class="carry-where"
        >Move into {target.id === store.rootId ? 'My files' : target.name}</span
      >
    {/if}
  </div>
{/if}

<Tooltip controller={tip} delay={450}>
  <TooltipContent side="right" sideOffset={12} collisionPadding={16} data-rich="">
    {#snippet children(state: TooltipContentState<Id>)}
      {@const item = state.payload ? store.item(state.payload) : undefined}
      {#if item}
        <span class="tip-head"
          ><span class="tip-title">{item.id === store.rootId ? 'My files' : item.name}</span></span
        >
        <span class="tip-meta">
          <span
            >{item.type === 'folder'
              ? plural(store.count(item.id), 'item')
              : `${kindName(item)} · ${formatSize(item.size)}`}</span
          >
          <span class="tip-meta">
            {store.actorName(item.updatedBy)} · {relativeTime(item.updatedAt)}
          </span>
        </span>
        {#if item.description}<span class="tip-hint">{item.description}</span>{/if}
        {#if store.sharesOf(item.id).length}
          <span class="tip-meta"
            ><Icon icon={Link} size="sm" />{plural(store.sharesOf(item.id).length, 'link')} · {store.sharesOf(
              item.id,
            )[0].permission}</span
          >
        {/if}
      {/if}
    {/snippet}
  </TooltipContent>
</Tooltip>

<style>
  .viewport {
    position: fixed;
    inset: 0;
    overflow: hidden;
    touch-action: none;
    cursor: grab;
    background:
      radial-gradient(
          circle at center,
          color-mix(in oklch, var(--color-border) 70%, var(--color-bg)) 1px,
          transparent 1.5px
        )
        0 0 / 24px 24px,
      var(--color-bg);
  }
  .viewport[data-dragging] {
    cursor: grabbing;
  }
  .world {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
  }
  .world[data-glide] {
    transition: transform 420ms var(--ease-standard);
  }
  .edges {
    position: absolute;
    overflow: visible;
    width: 1px;
    height: 1px;
    max-width: none; /* the reset's 100% of a zero-width world would hide it */
  }
  .edges path {
    fill: none;
    stroke-width: 1.5;
    stroke-linecap: round;
    opacity: 0.55;
    transition: d 420ms var(--ease-standard);
  }
  .edges path[data-role='ancestor'] {
    stroke-width: 2.5;
    opacity: 0.8;
  }
  .edges path[data-role='sibling'] {
    stroke-dasharray: 2 5;
    opacity: 0.45;
  }
  /* links to an outer ring run behind the inner one: quieter */
  .edges path[data-far] {
    opacity: 0.28;
  }
  .edges path {
    transition:
      d 420ms var(--ease-standard),
      opacity var(--duration-fast) var(--ease-standard);
  }
  /* Hover traces a node's path to the centre: the rest steps back. */
  .viewport[data-tracing] .edges path:not([data-lit]) {
    opacity: 0.12;
  }
  .viewport[data-tracing] .edges path[data-lit] {
    opacity: 1;
    stroke-width: 2.5;
  }
  .viewport[data-tracing] .node:not([data-lit]) {
    opacity: 0.5;
  }

  /* A node: an icon tile (folders rounded squares, files circles) and its name, below it on a ring (radial) or
     beside it (tree). The tile carries the state; the name stays plain text on the canvas colour, which also
     masks the links that pass behind it. */
  .node {
    position: absolute;
    top: 0;
    left: 0;
    width: var(--node-w);
    --t: var(--tile);
    transition:
      translate 420ms var(--ease-standard),
      opacity var(--duration-fast) var(--ease-standard);
  }
  .node[data-role='focus'] {
    width: var(--focus-w);
    --t: var(--focus-tile);
  }
  .main {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    width: 100%;
    padding: 0;
    font: var(--type-caption);
    color: var(--color-fg);
    text-align: center;
    background: none;
    border: 0;
    cursor: pointer;
  }
  .viewport[data-layout='tree'] .main {
    flex-direction: row;
    gap: var(--space-2);
    height: var(--node-h);
    font: var(--type-ui);
    text-align: start;
  }
  .viewport[data-layout='tree'] .node[data-role='focus'] .main {
    height: var(--focus-h);
  }
  .tile {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    width: var(--t);
    height: var(--t);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    transition:
      background var(--duration-fast) var(--ease-standard),
      border-color var(--duration-fast) var(--ease-standard),
      box-shadow var(--duration-fast) var(--ease-standard);
  }
  .tile[data-shape='file'] {
    border-radius: var(--radius-full);
  }
  .node[data-type='folder'] .tile {
    background: color-mix(in oklch, var(--edge) 10%, var(--color-surface));
  }
  .main:hover .tile {
    border-color: var(--color-border-strong);
    background: var(--color-surface-hover);
  }
  .main:active .tile {
    background: var(--color-surface-active);
  }
  .main:focus-visible {
    outline: none;
  }
  .main:focus-visible .tile {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }
  .name {
    display: -webkit-box;
    max-width: 100%;
    padding: 0 var(--space-1);
    overflow: hidden;
    overflow-wrap: anywhere;
    background: var(--color-bg);
    border-radius: var(--radius-sm);
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  .viewport[data-layout='tree'] .name {
    display: block;
    flex: 1;
    min-width: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* pinned, shared: small badges on the tile's lower right corner */
  .marks {
    position: absolute;
    right: -6px;
    bottom: -4px;
    display: flex;
    gap: 2px;
  }
  .marks :global(svg) {
    box-sizing: content-box;
    width: 10px;
    height: 10px;
    padding: 2px;
    color: var(--color-fg-muted);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-full);
  }

  /* The focus: a bigger tile with its folder's colour round it, and its name in weight. */
  .node[data-role='focus'] .main {
    cursor: default;
  }
  .node[data-role='focus'] .tile {
    border: 2px solid var(--edge);
  }
  .node[data-role='focus'] .name {
    font: var(--type-label);
    font-weight: var(--weight-strong);
  }
  .node[data-role='ancestor'] .tile {
    background: var(--color-bg-subtle);
  }
  .node[data-role='ancestor'] .name,
  .node[data-role='sibling'] .name {
    color: var(--color-fg-muted);
  }
  .node[data-role='sibling'] .tile {
    background: transparent;
    border-style: dashed;
  }
  .node[data-role='sibling'] .main:hover .name,
  .node[data-role='ancestor'] .main:hover .name {
    color: var(--color-fg);
  }
  .node[data-selected] .tile {
    background: var(--color-accent-subtle);
    border-color: var(--color-accent);
  }
  .node[data-selected] .name {
    color: var(--color-accent-text);
  }
  .node[data-open] .tile {
    border-color: var(--color-accent);
    box-shadow: 0 0 0 3px var(--color-accent-subtle);
  }

  /* The count bubble: a peek toggle on the tile's outer upper corner (tree: the row's end). */
  .bubble {
    position: absolute;
    top: 0;
    left: calc(50% + var(--t) / 2);
    translate: -45% -35%;
    min-width: 20px;
    height: 20px;
    padding-inline: var(--space-1);
    font: var(--type-caption);
    font-variant-numeric: tabular-nums;
    color: var(--color-fg-muted);
    background: var(--color-surface);
    border: 1.5px solid var(--edge);
    border-radius: var(--radius-full);
    cursor: pointer;
    transition:
      background var(--duration-fast) var(--ease-standard),
      color var(--duration-fast) var(--ease-standard);
  }
  .node[data-side='left'] .bubble {
    left: calc(50% - var(--t) / 2);
    translate: -55% -35%;
  }
  .viewport[data-layout='tree'] .bubble {
    top: 50%;
    left: auto;
    right: 0;
    translate: 50% -50%;
  }
  .bubble:hover {
    background: var(--color-surface-hover);
    color: var(--color-fg);
  }
  .bubble[aria-expanded='true'] {
    color: var(--color-bg);
    background: var(--edge);
  }

  .main.renaming {
    cursor: text;
  }
  .main.renaming .tile {
    border-color: var(--color-fg-muted);
  }
  /* on a ring the name field is wider than the node, centred under the tile */
  .viewport[data-layout='radial'] .main.renaming > :global(:last-child) {
    width: 200px;
  }
  .main.renaming:has(:global([data-invalid])) .tile {
    border-color: var(--color-danger);
  }
  /* the validation note hangs below the field: above the nodes that follow */
  .node:has(.renaming) {
    z-index: 3;
  }

  .ghost {
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    align-items: center;
    width: var(--node-w);
    height: var(--node-h);
    transition: translate 420ms var(--ease-standard);
  }
  /* on a ring the + sits where a tile would */
  .viewport[data-layout='radial'] .ghost {
    justify-content: center;
    height: var(--tile);
  }

  .more {
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    width: var(--node-w);
    padding: 0;
    font: var(--type-caption);
    color: var(--color-fg-muted);
    background: none;
    border: 0;
    cursor: pointer;
    --t: var(--tile);
    transition: translate 420ms var(--ease-standard);
  }
  .viewport[data-layout='tree'] .more {
    flex-direction: row;
    gap: var(--space-2);
    height: var(--node-h);
  }
  .more .tile {
    font-variant-numeric: tabular-nums;
    background: transparent;
    border-style: dashed;
    border-color: var(--color-border-strong);
    border-radius: var(--radius-full);
  }
  .more:hover {
    color: var(--color-fg);
  }
  .more:hover .tile {
    background: var(--color-surface);
  }
  .more:focus-visible {
    outline: none;
  }
  .more:focus-visible .tile {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }

  /* Drag and drop */
  .viewport[data-dragging] .main {
    cursor: grabbing;
  }
  .node[data-carried] {
    opacity: 0.4;
  }
  .node[data-drop='ok'] .tile {
    background: var(--color-accent-subtle);
    border-color: var(--color-accent);
    box-shadow: 0 0 0 4px var(--color-accent-subtle);
  }
  .node[data-drop='no'] .main {
    cursor: not-allowed;
  }
  .carry {
    position: fixed;
    top: 0;
    left: 0;
    z-index: var(--z-popover);
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-width: var(--node-w);
    padding: var(--space-2) var(--space-3) var(--space-2) var(--space-2);
    font: var(--type-ui);
    color: var(--color-fg);
    background: var(--color-surface);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius);
    box-shadow: var(--shadow-float);
    pointer-events: none;
  }
  .carry-what {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }
  .carry-where {
    padding-inline-start: 26px;
    font: var(--type-caption);
    color: var(--color-accent-text);
  }

  @media (prefers-reduced-motion: reduce) {
    .world[data-glide],
    .node,
    .ghost,
    .more,
    .edges path {
      transition: none;
    }
  }
</style>
