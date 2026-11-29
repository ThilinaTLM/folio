<!--
  FolderIcon: a flat folder. A tabbed back panel, a straight front pocket, and (when the folder has items) a
  sheet peeking out. Two tints of the folder color, outlined in it; no shading. 24×24 grid.
  See docs/proposals/design-system.md#file-and-folder-icons.
-->
<script lang="ts">
  import type { FolderColor } from '#lib/folderColors.ts';

  let {
    color,
    emoji,
    size = 20,
    filled = true,
    open = false,
    shared = false,
    pinned = false,
    title,
  }: {
    /** One of the folder colors; omit for the default (--color-folder). */
    color?: FolderColor;
    /** A single emoji, shown on the pocket (sizes ≥ 24). */
    emoji?: string;
    size?: 16 | 20 | 24 | 32 | 48 | number;
    /** The folder has items: a sheet peeks out of the pocket. */
    filled?: boolean;
    /** Expanded / current folder: the sheet lifts a little higher. */
    open?: boolean;
    /** Shown as a link badge (sizes ≥ 24). */
    shared?: boolean;
    /** Shown as a pin badge (sizes ≥ 24). Shared wins when both are set. */
    pinned?: boolean;
    title?: string;
  } = $props();

  const fill = $derived(color ? `var(--color-folder-${color})` : 'var(--color-folder)');
  const badge = $derived(size < 24 ? null : shared ? 'shared' : pinned ? 'pinned' : null);
  const showEmoji = $derived(!!emoji && size >= 24);
  /* Strokes are in grid units: thicker on small icons so every size draws about a 1–2 px line. */
  const edge = $derived(size <= 16 ? 1.5 : size <= 20 ? 1.35 : size <= 32 ? 1.2 : 1);
</script>

<span
  class="folder-icon"
  data-color={color ?? 'default'}
  data-filled={filled ? '' : undefined}
  data-open={open ? '' : undefined}
  style:--_c={fill}
  style:--_size="{size}px"
  role={title ? 'img' : undefined}
  aria-label={title}
  aria-hidden={title ? undefined : 'true'}
>
  <svg width={size} height={size} viewBox="0 0 24 24">
    <g stroke-width={edge} stroke-linejoin="round" stroke-linecap="round">
      <!-- back panel with tab -->
      <path
        class="back"
        d="M2.75 12V6a2 2 0 0 1 2-2h3.8c.5 0 .97.22 1.3.6L11.25 6h8a2 2 0 0 1 2 2v4Z"
      />
      {#if filled}
        <!-- the sheet inside -->
        <g class="paper">
          <rect x="5.75" y="7.25" width="12.5" height="8" rx="1" />
          {#if size >= 32}<path class="lines" d="M8 9.25h6" />{/if}
        </g>
      {/if}
      <!-- front pocket -->
      <path class="front" d="M2.75 10.5h18.5v8.75a2 2 0 0 1-2 2H4.75a2 2 0 0 1-2-2Z" />
    </g>
    {#if badge}
      <g class="badge" transform="translate(19.5 18.5)">
        <circle class="badge-ring" r="5.5" />
        <circle class="badge-dot" r="4.25" />
        <g transform="scale(1.35)">
          {#if badge === 'shared'}
            <!-- shared: arrow out -->
            <path class="badge-glyph" d="M-1.4 1.4 1.4-1.4M-.6-1.5h2.1v2.1" />
          {:else}
            <!-- pinned: pin head + needle -->
            <circle class="badge-solid" cy="-.7" r="1.25" />
            <path class="badge-glyph" d="M0 .4v1.6" />
          {/if}
        </g>
      </g>
    {/if}
  </svg>
  {#if showEmoji}<span class="emoji">{emoji}</span>{/if}
</span>

<style>
  .folder-icon {
    position: relative;
    display: inline-grid;
    flex: none;
    line-height: 0;
    vertical-align: middle;
  }
  svg {
    overflow: visible;
  }
  /* Dark surfaces swallow a light tint, so dark mode takes more of the folder color. */
  .back {
    fill: light-dark(
      color-mix(in oklch, var(--_c) 34%, var(--color-surface)),
      color-mix(in oklch, var(--_c) 62%, var(--color-surface))
    );
    stroke: var(--_c);
  }
  .front {
    fill: light-dark(
      color-mix(in oklch, var(--_c) 18%, var(--color-surface)),
      color-mix(in oklch, var(--_c) 36%, var(--color-surface))
    );
    stroke: var(--_c);
  }
  .paper {
    transition: translate var(--duration-fast) var(--ease-standard);
  }
  .paper rect {
    fill: var(--color-paper);
    stroke: color-mix(in oklch, var(--_c) 60%, var(--color-surface));
  }
  .paper .lines {
    stroke: color-mix(in oklch, var(--_c) 45%, var(--color-surface));
    stroke-width: 1;
  }
  [data-open] .paper,
  :global(:hover > .folder-icon) .paper {
    translate: 0 -1px;
  }
  .badge-ring {
    fill: var(--color-surface);
  }
  .badge-dot {
    fill: var(--color-fg-muted);
  }
  .badge-solid {
    fill: var(--color-surface);
  }
  .badge-glyph {
    fill: none;
    stroke: var(--color-surface);
    stroke-width: 0.95;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .emoji {
    position: absolute;
    left: 50%;
    top: 66%;
    translate: -50% -50%;
    font-size: calc(var(--_size) * 0.36);
    line-height: 1;
    pointer-events: none;
  }
</style>
