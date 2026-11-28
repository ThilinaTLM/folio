<!--
  A window's chrome. Page components render their content inside one; the window manager (wm.svelte.ts) decides
  where it is. Windows float over the graph, several at once:
    drag the header to move · drag an edge or corner to resize · drag to the left/right edge to snap a half,
    to the top to maximise · double-click the header to maximise or restore · click anywhere to bring it forward.
    <Sheet title="Trash">
      {#snippet glyph()}<Icon icon={Trash2} size="md" />{/snippet}
      {#snippet actions()}<Tool icon={…} label="Empty trash" side="bottom" … />{/snippet}
      …content…
    </Sheet>
  Header: glyph · title · meta (e.g. a save state) · actions · previous/next · minimise · maximise · close.
  No breadcrumb: the title is the window's name; the prompt says where it lives.
  `onclose` replaces the default close (e.g. to confirm unsaved changes).
  Keys, while focused: esc close (unless `canEscape` says no) · f maximise · m minimise · alt+← / alt+→ snap ·
  j / k next / previous (with `prev` / `next`).
-->
<script module lang="ts">
  import { getContext, setContext } from 'svelte';
  const KEY = Symbol('folio-window');
  export interface WindowHandle {
    readonly id: string;
    readonly focused: boolean;
    /** Maximised to the whole viewport: the islands are gone, so the window shows its own tools. */
    readonly maximized: boolean;
  }
  export const setWindow = (h: WindowHandle) => setContext(KEY, h);
  /** The window a component is rendered in (undefined outside the window manager). */
  export const useWindow = () => getContext<WindowHandle | undefined>(KEY);
</script>

<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { defineShortcuts } from '#lib/app/shortcuts.ts';
  import { stage } from './stage.svelte.ts';
  import Tool from './Tool.svelte';
  import WindowGlyph from './WindowGlyph.svelte';
  import { wm, type Rect, type WinState } from './wm.svelte.ts';

  let {
    title,
    glyph,
    meta,
    actions,
    children,
    size = 'reading',
    onclose,
    canEscape = () => true,
    prev,
    next,
  }: {
    title: string;
    glyph?: Snippet;
    /** Quiet text right after the title, e.g. "Saved". */
    meta?: Snippet;
    actions?: Snippet;
    children: Snippet;
    /** Body padding: roomy for reading, tighter for tables, sheets and diagrams. */
    size?: 'reading' | 'wide';
    onclose?: () => void;
    canEscape?: () => boolean;
    prev?: { label: string; go: () => void };
    next?: { label: string; go: () => void };
  } = $props();

  const handle = useWindow();
  const id = handle?.id ?? '';
  const win = $derived(wm.windows.find((w) => w.id === id));
  const focused = $derived(!!handle?.focused);
  const r = $derived(win ? wm.frame(win) : { x: 0, y: 0, w: 0, h: 0 });
  const mode = $derived(win?.state ?? 'normal');
  const full = $derived(mode === 'max' && !wm.narrow);
  const close = () => (onclose ? onclose() : wm.close(id));
  const titleId = `win-title-${id}`;

  let el = $state<HTMLElement>();

  // Grow out of the node (or wherever it was opened from).
  onMount(() => {
    const from = win?.origin;
    if (win) win.origin = null;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (from) {
      const sx = from.w / r.w;
      const sy = from.h / r.h;
      el.animate(
        [
          {
            transformOrigin: '0 0',
            transform: `translate(${from.x - r.x}px, ${from.y - r.y}px) scale(${sx}, ${sy})`,
            opacity: 0.4,
          },
          { transformOrigin: '0 0', transform: 'none', opacity: 1 },
        ],
        { duration: 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      );
    } else {
      el.animate(
        [
          { opacity: 0, transform: 'translateY(12px) scale(0.98)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 200, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)' },
      );
    }
  });
  $effect(() => {
    if (focused && el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  });

  onMount(() =>
    defineShortcuts([
      {
        keys: 'escape',
        description: 'Close the window',
        group: 'Window',
        when: () => focused && canEscape(),
        run: close,
      },
      {
        keys: 'f',
        description: 'Maximise or restore',
        group: 'Window',
        when: () => focused && !wm.narrow,
        run: () => wm.toggleMax(id),
      },
      {
        keys: 'm',
        description: 'Minimise to the corner tray',
        group: 'Window',
        when: () => focused,
        run: () => wm.minimize(id),
      },
      {
        keys: 'alt+arrowleft',
        description: 'Snap to the left half',
        group: 'Window',
        when: () => focused && !wm.narrow,
        run: (e) => (e.preventDefault(), wm.snap(id, 'left')),
      },
      {
        keys: 'alt+arrowright',
        description: 'Snap to the right half',
        group: 'Window',
        when: () => focused && !wm.narrow,
        run: (e) => (e.preventDefault(), wm.snap(id, 'right')),
      },
      {
        keys: 'k',
        description: 'Previous',
        group: 'Window',
        when: () => focused && !!prev,
        run: () => prev?.go(),
      },
      {
        keys: 'j',
        description: 'Next',
        group: 'Window',
        when: () => focused && !!next,
        run: () => next?.go(),
      },
    ]),
  );

  // ---- moving and resizing --------------------------------------------------------------------
  type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
  let gesture: {
    kind: 'move' | Edge;
    x: number;
    y: number;
    start: Rect;
    pid: number;
    live: boolean;
  } | null = null;
  let moving = $state(false);

  function begin(e: PointerEvent, kind: 'move' | Edge) {
    if (e.button !== 0 || wm.narrow || !win) return;
    if (
      kind === 'move' &&
      (e.target as Element).closest('button, a, input, select, textarea, [role="button"]')
    )
      return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    gesture = { kind, x: e.clientX, y: e.clientY, start: { ...r }, pid: e.pointerId, live: false };
  }
  function drag(e: PointerEvent) {
    if (!gesture || e.pointerId !== gesture.pid || !win) return;
    const dx = e.clientX - gesture.x;
    const dy = e.clientY - gesture.y;
    if (!gesture.live) {
      if (Math.hypot(dx, dy) < 4) return;
      gesture.live = true;
      moving = true;
      if (gesture.kind === 'move' && mode !== 'normal') {
        // tear a snapped window off: back to its floating size, under the pointer at the same relative spot
        const ratio = (gesture.x - r.x) / r.w;
        gesture.start = { ...win.rect, x: gesture.x - ratio * win.rect.w, y: gesture.y - 20 };
      }
    }
    const s = gesture.start;
    if (gesture.kind === 'move') {
      wm.setRect(id, { ...s, x: s.x + dx, y: s.y + dy });
      wm.preview =
        e.clientX <= 8 ? 'left' : e.clientX >= wm.vw - 8 ? 'right' : e.clientY <= 8 ? 'max' : null;
      return;
    }
    const k = gesture.kind;
    let { x, y, w, h } = s;
    if (k.includes('e')) w = Math.max(320, s.w + dx);
    if (k.includes('s')) h = Math.max(200, s.h + dy);
    if (k.includes('w')) {
      w = Math.max(320, s.w - dx);
      x = s.x + s.w - w;
    }
    if (k.includes('n')) {
      h = Math.max(200, s.h - dy);
      y = s.y + s.h - h;
    }
    wm.setRect(id, { x, y, w, h });
  }
  function end(e: PointerEvent) {
    if (!gesture || e.pointerId !== gesture.pid) return;
    if (gesture.live && gesture.kind === 'move' && wm.preview) wm.snap(id, wm.preview as WinState);
    wm.preview = null;
    gesture = null;
    moving = false;
    wm.save();
  }
  const edges: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
</script>

{#if win && !win.min}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_element_to_interactive_role -->
  <section
    bind:this={el}
    class="window"
    role="dialog"
    aria-labelledby={titleId}
    tabindex="-1"
    data-focused={focused ? '' : undefined}
    data-state={wm.narrow ? 'max' : mode}
    data-full={full ? '' : undefined}
    data-size={size}
    data-moving={moving ? '' : undefined}
    style:left="{r.x}px"
    style:top="{r.y}px"
    style:width="{r.w}px"
    style:height="{r.h}px"
    style:z-index={win.z}
    onpointerdowncapture={() => wm.focus(id)}
  >
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <header
      class="head"
      onpointerdown={(e) => begin(e, 'move')}
      onpointermove={drag}
      onpointerup={end}
      onpointercancel={end}
      ondblclick={(e) =>
        !(e.target as Element).closest('button, a') && !wm.narrow && wm.toggleMax(id)}
    >
      {#if glyph}<span class="glyph">{@render glyph()}</span>{/if}
      <span class="name">
        <h1 id={titleId}>{title}</h1>
        {#if meta}<span class="meta">{@render meta()}</span>{/if}
      </span>
      <span class="tools">
        {#if actions}{@render actions()}{/if}
        {#if prev || next}
          <span class="wnav">
            <Tool
              label={prev ? prev.label : 'Nothing before this'}
              hint="Previous"
              shortcut="k"
              side="bottom"
              size="sm"
              disabled={!prev}
              onclick={() => prev?.go()}
            >
              {#snippet glyph()}<WindowGlyph name="prev" />{/snippet}
            </Tool>
            <Tool
              label={next ? next.label : 'Nothing after this'}
              hint="Next"
              shortcut="j"
              side="bottom"
              size="sm"
              disabled={!next}
              onclick={() => next?.go()}
            >
              {#snippet glyph()}<WindowGlyph name="next" />{/snippet}
            </Tool>
          </span>
        {/if}
        <span class="wctl">
          {#if full}
            <Tool
              label="Go to or do"
              hint="The prompt, over this window"
              shortcut="mod+k"
              side="bottom"
              size="sm"
              onclick={() => (ui.palette = true)}
            >
              {#snippet glyph()}<WindowGlyph name="search" />{/snippet}
            </Tool>
          {/if}
          <Tool
            label="Minimise"
            hint="Tuck it into the corner"
            shortcut="m"
            side="bottom"
            size="sm"
            onclick={() => wm.minimize(id)}
          >
            {#snippet glyph()}<WindowGlyph name="min" />{/snippet}
          </Tool>
          {#if !wm.narrow}
            <Tool
              label={mode === 'max' ? 'Restore' : 'Maximise'}
              hint="Or double-click the header; drag to an edge to snap"
              shortcut="f"
              side="bottom"
              size="sm"
              onclick={() => wm.toggleMax(id)}
            >
              {#snippet glyph()}<WindowGlyph name={mode === 'max' ? 'restore' : 'max'} />{/snippet}
            </Tool>
          {/if}
          <Tool
            label="Close"
            shortcut="escape"
            side="bottom"
            size="sm"
            tone="danger"
            onclick={close}
          >
            {#snippet glyph()}<WindowGlyph name="close" />{/snippet}
          </Tool>
        </span>
      </span>
    </header>
    <div class="frame">
      <div class="body" data-bare onscroll={() => stage.hush()}>{@render children()}</div>
    </div>
    {#if mode === 'normal' && !wm.narrow}
      {#each edges as edge (edge)}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="grip"
          data-edge={edge}
          onpointerdown={(e) => begin(e, edge)}
          onpointermove={drag}
          onpointerup={end}
          onpointercancel={end}
        ></div>
      {/each}
    {/if}
  </section>
{/if}

<style>
  .window {
    position: fixed;
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    box-shadow: var(--shadow-sm);
    outline: none;
    transition:
      left var(--duration-slow) var(--ease-standard),
      top var(--duration-slow) var(--ease-standard),
      width var(--duration-slow) var(--ease-standard),
      height var(--duration-slow) var(--ease-standard),
      box-shadow var(--duration-fast) var(--ease-standard);
  }
  .window[data-moving] {
    transition: none;
    user-select: none;
  }
  .window[data-focused] {
    box-shadow: var(--shadow-lg);
  }
  .window[data-full] {
    border: 0;
    border-radius: 0;
    box-shadow: none;
  }
  .window[data-full] .head,
  .window[data-full] .frame {
    border-radius: 0;
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: calc(var(--control-sm) + var(--space-2));
    padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
    border-bottom: 1px solid var(--color-border);
    border-radius: var(--radius) var(--radius) 0 0;
    cursor: grab;
    touch-action: none;
  }
  .window[data-moving] .head {
    cursor: grabbing;
  }
  .window:not([data-focused]) .head {
    background: var(--color-bg-subtle);
  }
  .window:not([data-focused]) h1 {
    color: var(--color-fg-muted);
  }
  .window[data-state='max'] .head,
  .window[data-state='left'] .head,
  .window[data-state='right'] .head {
    cursor: default;
  }
  .glyph,
  .tools {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    flex: none;
  }
  .glyph {
    width: var(--icon-sm);
    height: var(--icon-sm);
    justify-content: center;
  }
  .name {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
  }
  h1 {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font: var(--type-label);
  }
  .meta {
    display: inline-flex;
    flex: none;
  }

  .frame {
    display: flex;
    flex: 1;
    min-height: 0;
    border-radius: 0 0 var(--radius) var(--radius);
    overflow: hidden;
  }
  .body {
    flex: 1;
    min-width: 0;
    overflow: auto;
    padding: var(--space-6) var(--space-8) var(--space-8);
  }
  /* A viewer marked data-fill-window (a drawing) takes the whole body instead of a share of the viewport */
  .body :global([data-fill-window]) {
    height: 100%;
  }
  .window[data-size='wide'] .body {
    padding: var(--space-4);
  }
  .window[data-size='reading'] .body > :global(*) {
    max-width: var(--width-reading);
    margin-inline: auto;
  }

  .grip {
    position: absolute;
    z-index: 1;
    touch-action: none;
  }
  .grip[data-edge='n'],
  .grip[data-edge='s'] {
    left: 8px;
    right: 8px;
    height: 8px;
    cursor: ns-resize;
  }
  .grip[data-edge='e'],
  .grip[data-edge='w'] {
    top: 8px;
    bottom: 8px;
    width: 8px;
    cursor: ew-resize;
  }
  .grip[data-edge='n'] {
    top: -4px;
  }
  .grip[data-edge='s'] {
    bottom: -4px;
  }
  .grip[data-edge='e'] {
    right: -4px;
  }
  .grip[data-edge='w'] {
    left: -4px;
  }
  .grip[data-edge$='e'][data-edge^='n'],
  .grip[data-edge$='w'][data-edge^='n'],
  .grip[data-edge$='e'][data-edge^='s'],
  .grip[data-edge$='w'][data-edge^='s'] {
    width: 14px;
    height: 14px;
  }
  .grip[data-edge='ne'] {
    top: -5px;
    right: -5px;
    cursor: nesw-resize;
  }
  .grip[data-edge='sw'] {
    bottom: -5px;
    left: -5px;
    cursor: nesw-resize;
  }
  .grip[data-edge='nw'] {
    top: -5px;
    left: -5px;
    cursor: nwse-resize;
  }
  .grip[data-edge='se'] {
    bottom: -5px;
    right: -5px;
    cursor: nwse-resize;
  }

  @media (prefers-reduced-motion: reduce) {
    .window {
      transition: none;
    }
  }
  @media (max-width: 760px) {
    .body {
      padding: var(--space-4);
    }
    .frame {
      flex-direction: column;
    }
    .wnav {
      display: none;
    }
    .head {
      padding-inline-start: var(--space-3);
      cursor: default;
    }
  }
</style>
