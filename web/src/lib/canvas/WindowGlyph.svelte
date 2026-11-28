<!--
  The window controls' own glyphs (Sheet header): drawn on one 16 px grid with the same optical box (about 8 px)
  and a chunky 2 px round stroke, so previous / next / minimise / maximise / restore / close read as one even set.
  Line-icon versions of these vary in size (a full-bleed square next to a short dash) and look like desktop chrome.
    <WindowGlyph name="close" />
-->
<script lang="ts">
  export type WindowGlyphName = 'prev' | 'next' | 'min' | 'max' | 'restore' | 'close' | 'search';
  let { name }: { name: WindowGlyphName } = $props();
</script>

<svg class="wglyph" data-glyph={name} viewBox="0 0 16 16" aria-hidden="true">
  {#if name === 'prev'}
    <path d="M9.5 4 5.5 8l4 4" />
  {:else if name === 'next'}
    <path d="m6.5 4 4 4-4 4" />
  {:else if name === 'min'}
    <path d="M4 8h8" />
  {:else if name === 'max'}
    <rect x="4" y="4" width="8" height="8" rx="2.5" />
  {:else if name === 'restore'}
    <rect x="3.5" y="6" width="6.5" height="6.5" rx="2" />
    <path d="M6.5 3.5h4a2 2 0 0 1 2 2v4" />
  {:else if name === 'close'}
    <path d="m4.5 4.5 7 7m0-7-7 7" />
  {:else if name === 'search'}
    <circle cx="7.25" cy="7.25" r="3.25" />
    <path d="m9.75 9.75 2.25 2.25" />
  {/if}
</svg>

<style>
  .wglyph {
    width: var(--icon-sm);
    height: var(--icon-sm);
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition:
      rotate var(--duration-fast) var(--ease-spring),
      scale var(--duration-fast) var(--ease-spring),
      translate var(--duration-fast) var(--ease-spring);
  }
</style>
