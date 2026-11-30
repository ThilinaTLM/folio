<!--
  Image viewer: fit by default, zoom and pan with no library. Pure: `url` in, `onerror` out (the caller mints a new
  signed URL). The maths lives in zoom.ts.
    Keys (focused window only): + / - zoom · 0 fit · 1 actual size.   Mouse: wheel zooms around the cursor, drag
    pans, double-click toggles fit and 100% at the point clicked.   Touch: pinch, drag, double-tap.
  Header tools (HeaderTools): zoom out, readout (click: fit), zoom in, fit / actual size, background.
  Zoom resets to fit when the file changes. The picture is drawn pixelated above 200%.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Maximize, Minus, Palette, Plus } from '#lib/icons/index.ts';
  import Tool from '#lib/canvas/Tool.svelte';
  import { useWindow } from '#lib/canvas/Sheet.svelte';
  import { defineShortcuts } from '#lib/app/shortcuts.ts';
  import { formatSize } from '#lib/app/format.ts';
  import HeaderTools from './HeaderTools.svelte';
  import Tray from './Tray.svelte';
  import {
    clampView,
    fitScale,
    fitView,
    isFit,
    percent,
    pixelated,
    stepScale,
    toggleScale,
    wheelFactor,
    zoomAt,
    type View,
  } from './zoom.ts';

  let {
    url,
    name,
    size,
    contentType = 'image/*',
    alt = name,
    onerror,
  }: {
    url: string;
    name: string;
    size: number;
    contentType?: string;
    alt?: string;
    /** The image failed to load (e.g. the signed URL lapsed). */
    onerror?: () => void;
  } = $props();

  const win = useWindow();
  const focused = () => win?.focused ?? true;

  let stage = $state<HTMLElement>();
  let vw = $state(0);
  let vh = $state(0);
  let nat = $state<{ w: number; h: number } | null>(null);
  /** null = fit (follows the window size); otherwise the user's view. */
  let free = $state<View | null>(null);
  let smooth = $state(false);
  let dragging = $state(false);

  const vp = $derived({ w: vw, h: vh });
  const img = $derived(nat ?? { w: 1, h: 1 });
  const view = $derived<View>(free ? clampView(free, vp, img) : fitView(vp, img));
  const atFit = $derived(isFit(view, vp, img));
  const fit = $derived(fitScale(vp, img));

  // New file: back to fit, and the old size is not the new one.
  let lastKey = '';
  $effect(() => {
    const k = `${name}\0${size}`;
    if (k === lastKey) return;
    lastKey = k;
    free = null;
    nat = null;
  });

  function set(v: View, animate: boolean) {
    smooth = animate;
    free = isFit(v, vp, img) ? null : v;
  }
  const centre = () => ({ x: vw / 2, y: vh / 2 });
  function zoomTo(scale: number, at = centre(), animate = true) {
    if (!nat) return;
    set(zoomAt(view, scale, at.x, at.y, vp, img), animate);
  }
  const step = (dir: 1 | -1) => zoomTo(stepScale(view.scale, dir, fit));
  const toFit = () => set(fitView(vp, img), true);
  const actual = () => zoomTo(1);
  const toggle = (at = centre(), animate = true) => zoomTo(toggleScale(view, vp, img), at, animate);

  // ---- Keys: only the focused window; none clash with the window's f m e j k esc ` ---------------
  onMount(() =>
    defineShortcuts(
      [
        { keys: ['=', 'shift+='], description: 'Zoom in', run: () => step(1) },
        { keys: '-', description: 'Zoom out', run: () => step(-1) },
        { keys: '0', description: 'Fit image to window', run: toFit },
        { keys: '1', description: 'Actual size (100%)', run: actual },
      ].map((d) => ({ ...d, group: 'Image', when: focused })),
    ),
  );

  // ---- Pointer: drag to pan, two fingers to pinch ------------------------------------------------
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: { dist: number; scale: number } | null = null;
  let moved = 0;
  let lastTap = { t: 0, x: 0, y: 0 };
  let lastTouchToggle = 0;

  const local = (e: { clientX: number; clientY: number }) => {
    const r = stage!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  function down(e: PointerEvent) {
    if (!nat || (e.pointerType === 'mouse' && e.button !== 0)) return;
    stage!.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    moved = 0;
    if (pointers.size === 2) pinch = { dist: spread().dist || 1, scale: view.scale };
    dragging = pointers.size === 1;
  }
  function move(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev || !nat) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    smooth = false;
    if (pointers.size >= 2 && pinch) {
      const s = spread();
      // Zoom about the midpoint, then follow it as the fingers travel.
      const next = zoomAt(view, pinch.scale * (s.dist / pinch.dist), s.x, s.y, vp, img);
      const v = { ...next, x: next.x + (p.x - prev.x) / 2, y: next.y + (p.y - prev.y) / 2 };
      set(clampView(v, vp, img), false);
      moved += 10;
    } else {
      const dx = p.x - prev.x;
      const dy = p.y - prev.y;
      moved += Math.abs(dx) + Math.abs(dy);
      set(clampView({ ...view, x: view.x + dx, y: view.y + dy }, vp, img), false);
    }
  }
  function up(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return;
    pinch = null;
    dragging = false;
    if (pointers.size === 1) {
      // One finger stays down after a pinch: carry on panning from where it is.
      dragging = true;
      return;
    }
    if (e.pointerType === 'touch' && e.type === 'pointerup' && moved < 8) {
      const p = local(e);
      const now = performance.now();
      if (now - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) {
        lastTouchToggle = now;
        lastTap = { t: 0, x: 0, y: 0 };
        toggle(p);
      } else lastTap = { t: now, ...p };
    }
  }
  function dbl(e: MouseEvent) {
    if (performance.now() - lastTouchToggle < 600) return; // the touch path already handled it
    toggle(local(e));
  }

  // Wheel needs a non-passive listener to stop the page from scrolling or zooming.
  $effect(() => {
    const el = stage;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!nat) return;
      const p = local(e);
      set(
        zoomAt(view, view.scale * wheelFactor(e.deltaY, e.deltaMode, e.ctrlKey), p.x, p.y, vp, img),
        false,
      );
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  type Bg = 'surface' | 'checker' | 'dark';
  const BGS: { value: Bg; label: string }[] = [
    { value: 'surface', label: 'Surface' },
    { value: 'checker', label: 'Checkerboard' },
    { value: 'dark', label: 'Dark' },
  ];
  let bg = $state<Bg>('surface');
  const nextBg = $derived(BGS[(BGS.findIndex((b) => b.value === bg) + 1) % BGS.length]);
  const bgLabel = $derived(BGS.find((b) => b.value === bg)!.label);

  const facts = $derived(
    [nat && `${nat.w} × ${nat.h}`, formatSize(size), contentType].filter(Boolean).join(' · '),
  );
</script>

<HeaderTools {tools} />

{#snippet tools(toolSize: 'sm' | 'md', side: 'right' | 'bottom')}
  <Tray label="Zoom">
    <Tool
      icon={Minus}
      label="Zoom out"
      shortcut="-"
      size={toolSize}
      {side}
      onclick={() => step(-1)}
    />
    <Tool
      label="Zoom {percent(view.scale)}"
      hint="Click to fit the window"
      size={toolSize}
      {side}
      onclick={toFit}
    >
      {#snippet glyph()}<span class="readout">{percent(view.scale)}</span>{/snippet}
    </Tool>
    <Tool icon={Plus} label="Zoom in" shortcut="+" size={toolSize} {side} onclick={() => step(1)} />
  </Tray>
  {#if atFit && view.scale < 1}
    <Tool
      label="Actual size"
      hint="Show at 100%"
      shortcut="1"
      size={toolSize}
      {side}
      onclick={actual}
    >
      {#snippet glyph()}<span class="readout">1:1</span>{/snippet}
    </Tool>
  {:else}
    <Tool
      icon={Maximize}
      label="Fit to window"
      shortcut="0"
      size={toolSize}
      {side}
      onclick={toFit}
    />
  {/if}
  <Tool
    icon={Palette}
    label="Background: {bgLabel}"
    hint="Switch to {nextBg.label.toLowerCase()}"
    size={toolSize}
    {side}
    onclick={() => (bg = nextBg.value)}
  />
{/snippet}

<div
  class="stage"
  data-fill-window
  data-bg={bg}
  data-dragging={dragging || undefined}
  data-zoomed={!atFit || undefined}
  bind:this={stage}
  bind:clientWidth={vw}
  bind:clientHeight={vh}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  ondblclick={dbl}
  role="presentation"
>
  <img
    class:smooth
    class:pixelated={pixelated(view.scale)}
    class:ready={!!nat}
    src={url}
    {alt}
    draggable="false"
    width={nat?.w}
    height={nat?.h}
    style:transform="translate({view.x}px, {view.y}px) scale({view.scale})"
    onload={(e) => {
      const el = e.currentTarget as HTMLImageElement;
      nat = { w: el.naturalWidth || 1, h: el.naturalHeight || 1 };
    }}
    {onerror}
  />
  <p class="facts" aria-live="polite">{facts}</p>
</div>

<style>
  .stage {
    position: relative;
    overflow: hidden;
    height: 70dvh; /* outside a window; inside one, data-fill-window fills it */
    min-height: 12rem;
    touch-action: none; /* we handle pinch and pan */
    user-select: none;
    background: var(--color-bg-subtle);
    cursor: default;
  }
  .stage[data-zoomed] {
    cursor: grab;
  }
  .stage[data-dragging][data-zoomed] {
    cursor: grabbing;
  }
  .stage[data-bg='surface'] {
    background: var(--color-bg-subtle);
  }
  .stage[data-bg='dark'] {
    background: color-mix(in oklch, black 88%, var(--color-bg));
  }
  /* Two quiet greys from the foreground colour, so it follows the colour scheme. */
  .stage[data-bg='checker'] {
    --check: color-mix(in oklch, var(--color-fg) 9%, var(--color-surface));
    background-color: var(--color-surface);
    background-image: conic-gradient(
      var(--check) 25%,
      transparent 0 50%,
      var(--check) 0 75%,
      transparent 0
    );
    background-size: 20px 20px;
  }
  img {
    position: absolute;
    top: 0;
    left: 0;
    max-width: none;
    transform-origin: 0 0;
    will-change: transform;
    opacity: 0; /* until it has a size: no jump when it loads */
  }
  img.ready {
    opacity: 1;
  }
  img.pixelated {
    image-rendering: pixelated;
  }
  @media (prefers-reduced-motion: no-preference) {
    img.smooth {
      transition: transform var(--duration-fast) ease-out;
    }
  }
  .facts {
    position: absolute;
    left: var(--space-3);
    bottom: var(--space-3);
    margin: 0;
    padding: var(--space-1) var(--space-2);
    border-radius: var(--radius-sm);
    background: color-mix(in oklch, var(--color-surface) 80%, transparent);
    color: var(--color-fg-muted);
    font: var(--type-caption);
    pointer-events: none;
  }
  .readout {
    font: var(--type-caption);
    font-variant-numeric: tabular-nums;
  }
</style>
