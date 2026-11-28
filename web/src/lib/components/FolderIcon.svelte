<!--
  FolderIcon: a pocket folder. A back panel with a tab, a front pocket with a dipped lip,
  and (when the folder has items) a sheet peeking out. 24×24 grid.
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
    <!-- back panel with tab -->
    <path
      class="back"
      d="M2.5 5.75A2.25 2.25 0 0 1 4.75 3.5h3.9c.6 0 1.17.27 1.55.73L11.4 5.7h7.85a2.25 2.25 0 0 1 2.25 2.25V18.5H2.5Z"
    />
    {#if filled}
      <!-- the sheet inside -->
      <g class="paper">
        <rect x="5.5" y="6.75" width="13" height="9.5" rx="1.5" />
        {#if size >= 32}<path class="lines" d="M7.75 9h5.5M7.75 10.9h7.5" />{/if}
      </g>
    {/if}
    <!-- front pocket with a dipped lip -->
    <path
      class="front"
      d="M2.5 11.1c0-.74.68-1.3 1.41-1.15C6.6 10.5 9.2 12.4 12 12.4s5.4-1.9 8.09-2.45c.73-.15 1.41.4 1.41 1.15v7.65A2.25 2.25 0 0 1 19.25 21H4.75A2.25 2.25 0 0 1 2.5 18.75Z"
    />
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
  .back {
    fill: color-mix(in oklch, var(--_c), black 22%);
  }
  .paper rect {
    fill: var(--color-paper);
    stroke: color-mix(in oklch, var(--_c), black 30%);
    stroke-width: 0.6;
    transform-origin: 12px 12px;
    transform: rotate(-4deg);
    transition: transform var(--duration-fast) var(--ease-spring);
  }
  .paper .lines {
    stroke: color-mix(in oklch, var(--_c), var(--color-surface) 35%);
    stroke-width: 1;
    stroke-linecap: round;
    transform-origin: 12px 12px;
    transform: rotate(-4deg);
    transition: transform var(--duration-fast) var(--ease-spring);
  }
  [data-open] .paper rect,
  [data-open] .paper .lines,
  :global(:hover > .folder-icon) .paper rect,
  :global(:hover > .folder-icon) .paper .lines {
    transform: translateY(-1.5px) rotate(-7deg);
  }
  .front {
    fill: var(--_c);
  }
  .badge-ring {
    fill: var(--color-surface);
  }
  .badge-dot {
    fill: var(--color-fg);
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
    top: 69%;
    translate: -50% -50%;
    font-size: calc(var(--_size) * 0.36);
    line-height: 1;
    pointer-events: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .paper rect,
    .paper .lines {
      transition: none;
    }
  }
</style>
