<!--
  The folder graph: the canvas content for a folder (layout in graph.ts). Nodes are files and folders,
  edges are parent → child links. Click a folder to travel (the camera glides, surviving nodes stay put),
  click a file to open it, ⇧/⌘-click to select. A folder's count bubble expands it in place (peek).
  Right click (menu key, Shift+F10) a node or the background for its menu (`onmenu`).
  Keys: ← parent · → expand / first child · ↑ ↓ along the column · enter open · space select · f2 rename.
  Wheel zooms around the pointer, drag the background to pan (Shift + wheel pans vertically); `camera` reports when the view was moved.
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
  import InlineName from './InlineName.svelte';
  import { edgePath, FOCUS_H, layoutGraph, NODE_H, NODE_W, type GraphNode } from './graph.ts';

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
  } = $props();

  // ---- layout ---------------------------------------------------------------------------------
  let expanded = $state<Id[]>([]);
  const childrenOf = (id: Id) => {
    const l = store.list(id);
    return [...l.pinned, ...l.folders, ...l.files];
  };
  const g = $derived(
    layoutGraph(
      { rootId: store.rootId, children: childrenOf, ancestors: (f) => store.ancestors(f) },
      focus,
      new Set(expanded),
    ),
  );
  const ghostAt = $derived.by(() => {
    const col = g.nodes.filter((n) => n.depth === g.focusDepth + 1 && n.parentId === focus.id);
    const last = col.reduce((m, n) => Math.max(m, n.y), -Infinity);
    const maxY = g.nodes
      .filter((n) => n.depth > g.focusDepth)
      .reduce((m, n) => Math.max(m, n.y), -Infinity);
    const y = col.length ? Math.max(last, maxY) + NODE_H + 8 : g.byId.get(focus.id)!.y;
    return { x: (g.focusDepth + 1) * (NODE_W + 80), y };
  });

  // Travelling resets peeks, the selection and the cursor.
  $effect(() => {
    void focus.id;
    untrack(() => {
      expanded = [];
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

  /** Frames the focus, its parent and everything to the right; adds ancestors while they fit. */
  export function recenter(animate = true) {
    if (!vw || !vh) return;
    const narrow = vw < 640;
    const pad = { t: 88, b: 96, l: narrow ? 16 : 40, r: narrow ? 16 : 40 };
    const aw = vw - pad.l - pad.r;
    const ah = vh - pad.t - pad.b;
    const right = g.nodes.filter((n) => n.depth >= g.focusDepth);
    const maxX = Math.max(...right.map((n) => n.x)) + NODE_W / 2;
    const width = (from: number) => maxX - from * (NODE_W + 80) + NODE_W / 2;
    // Start at the parent when it fits (at the smallest auto zoom), else at the focus; add ancestors while they fit.
    let start = Math.max(0, g.focusDepth - 1);
    if (width(start) * 0.75 > aw) start = g.focusDepth;
    while (start > 0 && width(start - 1) <= aw) start--;
    const framed = g.nodes.filter((n) => n.depth >= start);
    const minX = start * (NODE_W + 80) - NODE_W / 2;
    const minY = Math.min(...framed.map((n) => n.y)) - FOCUS_H / 2;
    const maxY = Math.max(...framed.map((n) => n.y), ghostAt.y) + FOCUS_H / 2;
    const fw = maxX - minX;
    const fh = maxY - minY;
    const sc = Math.min(1, Math.max(0.75, Math.min(aw / fw, ah / fh)));
    const fy = g.byId.get(focus.id)!.y;
    gliding = animate;
    s = sc;
    tx = fw * sc <= aw ? pad.l + (aw - fw * sc) / 2 - minX * sc : pad.l - minX * sc;
    ty = fh * sc <= ah ? pad.t + (ah - fh * sc) / 2 - minY * sc : pad.t + ah / 2 - fy * sc;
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
    if ((e.target as Element).closest('.node, .ghost') || e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, tx, ty, id: e.pointerId };
    try {
      viewport?.setPointerCapture(e.pointerId);
    } catch {
      /* a synthetic or already finished pointer */
    }
    gliding = false;
  }
  function onpointermove(e: PointerEvent) {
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
  function column(n: GraphNode) {
    return g.nodes.filter((m) => m.depth === n.depth).sort((a, b) => a.y - b.y);
  }
  /** Keyboard travel; FolderCanvas routes the arrow, enter, space, f2 and escape shortcuts here. */
  export function handleKey(e: KeyboardEvent) {
    const n = (cursor && g.byId.get(cursor)) || g.byId.get(focus.id);
    if (!n) return;
    const kids = g.nodes
      .filter((m) => m.parentId === n.item.id && m.role !== 'sibling' && m.role !== 'ancestor')
      .sort((a, b) => a.y - b.y);
    switch (e.key) {
      case 'ArrowRight':
        if (n.item.type !== 'folder') return;
        e.preventDefault();
        if (n.role === 'child' && !expanded.includes(n.item.id) && store.count(n.item.id))
          return toggleExpand(n.item.id, true);
        if (n.role === 'ancestor')
          return focusNode(
            g.nodes.find((m) => m.depth === n.depth + 1 && m.role !== 'sibling')?.item.id,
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
  const nodeH = (n: GraphNode) => (n.role === 'focus' ? FOCUS_H : NODE_H);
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
  data-dragging={drag ? '' : undefined}
  inert={dim}
  style:--node-w="{NODE_W}px"
  style:--node-h="{NODE_H}px"
  style:--focus-h="{FOCUS_H}px"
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
        {@const a = g.byId.get(e.from)}
        {@const b = g.byId.get(e.to)}
        {#if a && b}
          <path
            data-role={e.role}
            style:d={`path("${edgePath(a, b)}")`}
            style:stroke={edgeColor(e.from)}
            in:fade={{ duration: 200 }}
          />
        {/if}
      {/each}
    </svg>

    <div
      role="group"
      aria-label="Folder graph of {focus.id === store.rootId ? 'My files' : focus.name}"
    >
      {#each g.nodes as n (n.item.id)}
        {@const h = nodeH(n)}
        {@const m = marks(n.item)}
        {@const count = n.item.type === 'folder' ? store.count(n.item.id) : 0}
        <div
          class="node"
          data-node={n.item.id}
          data-role={n.role}
          data-type={n.item.type}
          data-selected={isSel(n.item.id) ? '' : undefined}
          data-open={open === n.item.id ? '' : undefined}
          style:translate="{n.x - NODE_W / 2}px {n.y - h / 2}px"
          style:--edge={n.item.type === 'folder' ? edgeColor(n.item.id) : undefined}
          in:pop={{ start: 0.85, duration: 220 }}
          out:fade={{ duration: 120 }}
        >
          {#if ui.renamingId === n.item.id}
            <div class="main renaming">
              <ItemIcon item={n.item} size={20} />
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
                  onmouseenter={() => store.prefetch(n.item)}
                >
                  <ItemIcon item={n.item} size={20} />
                  <span class="name">{n.item.id === store.rootId ? 'My files' : n.item.name}</span>
                  {#if m.pinned && n.role !== 'ancestor'}<Icon
                      icon={Pin}
                      size="sm"
                      class="mark"
                    />{/if}
                  {#if m.shared && n.role !== 'ancestor'}<Icon
                      icon={Link}
                      size="sm"
                      class="mark"
                    />{/if}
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

    {#if ghost}
      <div class="ghost" style:translate="{ghostAt.x - NODE_W / 2}px {ghostAt.y - NODE_H / 2}px">
        {@render ghost()}
      </div>
    {/if}
  </div>
</div>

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

  .node {
    position: absolute;
    top: 0;
    left: 0;
    width: var(--node-w);
    transition: translate 420ms var(--ease-standard);
  }
  .main {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    height: var(--node-h);
    padding: 0 var(--space-3) 0 var(--space-2);
    font: var(--type-ui);
    color: var(--color-fg);
    text-align: start;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    cursor: pointer;
    transition:
      background var(--duration-fast) var(--ease-standard),
      border-color var(--duration-fast) var(--ease-standard);
  }
  .main:hover {
    border-color: var(--color-border-strong);
    background: var(--color-surface-hover);
  }
  .main:active {
    background: var(--color-surface-active);
  }
  .main:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .main :global(.mark) {
    flex: none;
    color: var(--color-fg-subtle);
  }

  /* The focus stands out by weight and border, not size: same type as the other nodes. It may grow up to
     64 px wider than a column to fit its name, centred on its spot; the overflow covers only the ends of
     its own edges (the gap between columns is 80). Longer names still ellipsize; the tooltip has the rest. */
  .node[data-role='focus'] {
    width: max-content;
    min-width: var(--node-w);
    max-width: calc(var(--node-w) + 64px);
    transform: translateX(calc(var(--node-w) / 2 - 50%));
  }
  .node[data-role='focus'] .main {
    height: var(--focus-h);
    padding-inline: var(--space-3);
    font: var(--type-label);
    font-weight: var(--weight-strong);
    border: 2px solid var(--edge);
    cursor: default;
  }
  .node[data-role='ancestor'] .main {
    color: var(--color-fg-muted);
    background: var(--color-bg-subtle);
  }
  .node[data-role='sibling'] .main {
    color: var(--color-fg-muted);
    background: transparent;
    border-style: dashed;
  }
  .node[data-role='sibling'] .main:hover,
  .node[data-role='ancestor'] .main:hover {
    color: var(--color-fg);
    background: var(--color-surface);
  }
  .node[data-selected] .main {
    background: var(--color-accent-subtle);
    border-color: var(--color-accent);
  }

  .node[data-open] .main {
    border-color: var(--color-accent);
    box-shadow: 0 0 0 3px var(--color-accent-subtle);
  }

  .bubble {
    position: absolute;
    top: 50%;
    right: 0;
    translate: 50% -50%;
    min-width: 22px;
    height: 22px;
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
  .bubble:hover {
    background: var(--color-surface-hover);
    color: var(--color-fg);
  }
  .bubble[aria-expanded='true'] {
    color: var(--color-bg);
    background: var(--edge);
  }

  .main.renaming {
    border-color: var(--color-fg-muted);
    cursor: text;
  }
  .main.renaming:has(:global([data-invalid])) {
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
    transition: translate 420ms var(--ease-standard);
  }

  @media (prefers-reduced-motion: reduce) {
    .world[data-glide],
    .node,
    .ghost,
    .edges path {
      transition: none;
    }
  }
</style>
