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
  Header: glyph · title · lead (a mode switch, right after the title) · meta (e.g. a save state) · actions
  (the few things done often: save, share) · More · minimise · maximise · close.
  More (⋯) holds the rest: the page's `menu` (handled by `onmenu`), then a Window section (previous / next,
  snap left / right). Every window has it, so the title bar reads the same everywhere.
  `onrename` makes the title editable in place: click it while the window is focused, or press F2; Enter commits,
  Esc cancels, blur commits; return a message to refuse the name (it shows under the title).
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
  import { onMount, tick, type Snippet } from 'svelte';
  import { ui } from '#lib/app/ui.svelte.ts';
  import type { MenuEntry } from '#lib/components/index.ts';
  import { ChevronLeft, ChevronRight, More, SnapLeft, SnapRight } from '#lib/icons/index.ts';
  import { defineShortcuts } from '#lib/app/shortcuts.ts';
  import { stage } from './stage.svelte.ts';
  import Tool from './Tool.svelte';
  import WindowGlyph from './WindowGlyph.svelte';
  import { wm, type Rect, type WinState } from './wm.svelte.ts';

  let {
    title,
    glyph,
    meta,
    lead,
    actions,
    menu = [],
    onmenu,
    children,
    size = 'reading',
    flush = false,
    onclose,
    onrename,
    renaming = $bindable(false),
    canEscape = () => true,
    prev,
    next,
  }: {
    title: string;
    glyph?: Snippet;
    /** Quiet text right after the title, e.g. "Saved". */
    meta?: Snippet;
    /** Controls on the left, right after the title (a mode switch). */
    lead?: Snippet;
    actions?: Snippet;
    /** The page's entries for More (⋯), before the Window section. */
    menu?: MenuEntry[];
    onmenu?: (value: string) => void;
    children: Snippet;
    /** Body padding: roomy for reading, tighter for tables, sheets and diagrams. */
    size?: 'reading' | 'wide';
    /** No body padding: the content (an editor) runs to the window's edges and fills its height. */
    flush?: boolean;
    onclose?: () => void;
    /** Makes the title editable in place. Returns an error message to refuse the name. */
    onrename?: (name: string) => string | void;
    /** The title is being edited (bindable, so a menu entry can start it). */
    renaming?: boolean;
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

  // ---- More (⋯): the page's entries, then the window's own less-used controls ------------------
  const tile = { group: 'tiles' } as const;
  const moreMenu = $derived<MenuEntry[]>([
    ...menu,
    { type: 'label', label: 'Window' },
    ...(prev || next
      ? ([
          {
            value: 'win:prev',
            label: 'Previous',
            icon: ChevronLeft,
            shortcut: 'k',
            disabled: !prev,
            ...tile,
          },
          {
            value: 'win:next',
            label: 'Next',
            icon: ChevronRight,
            shortcut: 'j',
            disabled: !next,
            ...tile,
          },
        ] as MenuEntry[])
      : []),
    { value: 'win:left', label: 'Snap left', icon: SnapLeft, shortcut: 'alt+arrowleft', ...tile },
    {
      value: 'win:right',
      label: 'Snap right',
      icon: SnapRight,
      shortcut: 'alt+arrowright',
      ...tile,
    },
  ]);
  function onMore(v: string) {
    if (v === 'win:prev') return prev?.go();
    if (v === 'win:next') return next?.go();
    if (v === 'win:left') return wm.snap(id, 'left');
    if (v === 'win:right') return wm.snap(id, 'right');
    onmenu?.(v);
  }

  // ---- renaming the title in place ----------------------------------------------------------
  let nameDraft = $state('');
  let nameError = $state('');
  let titleDown = false; // a pointer went down on the title of an already focused window
  let renameTimer: ReturnType<typeof setTimeout> | undefined;
  /** Seeds and selects the input when it appears (however `renaming` was switched on). */
  let openedAt = 0;
  function openName(node: HTMLInputElement) {
    nameDraft = title;
    nameError = '';
    openedAt = performance.now();
    tick().then(() => {
      node.focus();
      node.select();
    });
  }
  function startRename() {
    if (onrename) renaming = true;
  }
  function stopRename() {
    clearTimeout(renameTimer);
    renaming = false;
    nameError = '';
    nameDraft = '';
  }
  /** Returns whether the name was taken (committed or unchanged). */
  function commitRename(): boolean {
    const name = nameDraft.trim();
    if (!name || name === title) return (stopRename(), true);
    const err = onrename?.(name);
    if (err) return ((nameError = err), false);
    stopRename();
    return true;
  }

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
        keys: 'f2',
        description: 'Rename',
        group: 'Window',
        when: () => focused && !!onrename && !renaming,
        run: (e) => (e.preventDefault(), startRename()),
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

  /** Menus, tooltips and popovers opened from the header render inside it, but aren't part of the title bar. */
  const POPUP =
    '[data-slot$="-content"], [role="menu"], [role="dialog"], [role="listbox"], [role="tooltip"], [popover]';
  /** Only popups inside the element that got the event: the window itself is a role="dialog" too. */
  const inPopup = (e: Event) => {
    const p = (e.target as Element).closest(POPUP);
    return !!p && p !== e.currentTarget && (e.currentTarget as Element).contains(p);
  };

  function begin(e: PointerEvent, kind: 'move' | Edge) {
    if (inPopup(e)) return;
    titleDown = kind === 'move' && !!onrename && focused && !!(e.target as Element).closest('h1');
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
    if (!gesture.live && titleDown) renameTimer = setTimeout(startRename, 260); // a double-click maximises instead
    titleDown = false;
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
    data-flush={flush ? '' : undefined}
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
      ondblclick={(e) => {
        clearTimeout(renameTimer);
        if (!(e.target as Element).closest('button, a, input') && !inPopup(e) && !wm.narrow)
          wm.toggleMax(id);
      }}
    >
      {#if glyph}<span class="glyph">{@render glyph()}</span>{/if}
      <span class="name">
        {#if renaming}
          <span class="rename">
            <input
              class="title-input"
              use:openName
              bind:value={nameDraft}
              aria-label="Name"
              aria-invalid={nameError ? 'true' : undefined}
              spellcheck="false"
              autocomplete="off"
              oninput={() => (nameError = '')}
              onblur={(e) => {
                if (!renaming) return;
                // a menu that opened this hands focus back to its trigger a moment later: take it again
                if (performance.now() - openedAt < 300) return void e.currentTarget.focus();
                if (!commitRename()) stopRename();
              }}
              onkeydown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitRename();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  stopRename();
                  el?.focus({ preventScroll: true });
                }
              }}
            />
            {#if nameError}<span class="note" role="alert">{nameError}</span>{/if}
          </span>
        {:else}
          <h1 id={titleId} data-renamable={onrename ? '' : undefined}>{title}</h1>
        {/if}
      </span>
      {#if lead}<span class="lead">{@render lead()}</span>{/if}
      <span class="grow"></span>
      {#if meta}<span class="meta">{@render meta()}</span>{/if}
      <span class="tools">
        {#if actions}{@render actions()}{/if}
        {#if !wm.narrow}
          <Tool
            icon={More}
            label="More"
            menu={moreMenu}
            onAction={onMore}
            menuAlign="end"
            side="bottom"
            size="sm"
          />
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
    outline: none;
    transition:
      left var(--duration-slow) var(--ease-standard),
      top var(--duration-slow) var(--ease-standard),
      width var(--duration-slow) var(--ease-standard),
      height var(--duration-slow) var(--ease-standard),
      box-shadow var(--duration-fast) var(--ease-standard);
  }
  .window {
    container: window-head / inline-size;
  }
  .window[data-moving] {
    transition: none;
    user-select: none;
  }
  .window[data-focused] {
    box-shadow: var(--shadow-float);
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
    flex: 0 1 auto;
    align-items: center;
    min-width: 3rem; /* intrinsic: a sliver of the name always shows */
  }
  .grow {
    flex: 1 1 0;
    min-width: 0;
  }
  .lead {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: var(--space-1);
    margin-inline-start: var(--space-1);
    padding-inline-start: var(--space-2);
    border-inline-start: 1px solid var(--color-border);
  }
  .window[data-focused] h1[data-renamable]:hover {
    cursor: text;
  }
  .rename {
    position: relative;
    display: inline-flex;
    min-width: 0;
  }
  /* the title's own font and box: editing it does not move anything */
  .title-input {
    field-sizing: content;
    min-width: 8ch;
    max-width: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    outline: none;
    background: transparent;
    color: var(--color-fg);
    font: var(--type-label);
    box-shadow: 0 1px 0 var(--color-fg-subtle); /* an underline that takes no space */
    cursor: text;
  }
  .title-input[aria-invalid='true'] {
    box-shadow: 0 1px 0 var(--color-danger);
  }
  .note {
    position: absolute;
    z-index: 3;
    top: calc(100% + var(--space-2));
    left: 0;
    padding: var(--space-1) var(--space-2);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    box-shadow: var(--shadow-float);
    color: var(--color-danger);
    font: var(--type-caption);
    white-space: nowrap;
  }
  h1 {
    min-width: 0;
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font: var(--type-label);
  }
  /* meta (a save state) sits at the right, next to the window's tools */
  .meta {
    display: inline-flex;
    flex: none;
  }
  /* a small window moves the lead (mode switch, viewer tools) to a second row under the title */
  @container window-head (max-width: 520px) {
    .head {
      flex-wrap: wrap;
    }
    .lead {
      order: 10;
      flex-basis: 100%;
      margin-inline: 0;
      padding-inline: 0;
      padding-block-end: var(--space-1);
      border-inline-start: 0;
    }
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
  .window[data-flush] .body,
  .window[data-flush][data-size] .body {
    padding: 0;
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
    .head {
      padding-inline-start: var(--space-3);
      cursor: default;
    }
  }
</style>
