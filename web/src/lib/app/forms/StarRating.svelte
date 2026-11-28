<!--
  Star rating on ui-sdk's Rating (radios under the stars: keyboard and screen readers work).
  Editable (bind:value) or read-only for averages, where the last star fills partially.
  There is no styled Rating primitive yet, so the look lives here.
-->
<script lang="ts">
  import Star from '@lucide/svelte/icons/star';
  import { Rating, RatingItem } from '@ui-sdk/svelte/rating';

  let {
    value = $bindable(null),
    max = 5,
    readOnly = false,
    size = 'md',
    label,
  }: {
    value?: number | null;
    max?: number;
    readOnly?: boolean;
    /** md = a --control-md square per star (easy to tap); sm = --icon-md (summaries). */
    size?: 'sm' | 'md';
    label: string;
  } = $props();
</script>

<div class="stars" data-size={size} data-readonly={readOnly ? '' : undefined}>
  <Rating
    aria-label={readOnly ? undefined : label}
    {max}
    {readOnly}
    deselectable={!readOnly}
    getValueLabel={(v, m) => `${label}: ${v} out of ${m}`}
    bind:value
  >
    <RatingItem>
      {#snippet children(s)}
        <span class="glyph">
          <Star class="back" aria-hidden="true" />
          <Star class="front" aria-hidden="true" style="clip-path: inset(0 {(1 - s.fill) * 100}% 0 0)" />
        </span>
      {/snippet}
    </RatingItem>
  </Rating>
</div>

<style>
  .stars {
    display: inline-flex;
  }
  .stars :global([data-slot='rating']) {
    display: inline-flex;
    gap: var(--space-1);
  }
  .stars :global([data-slot='rating-item']) {
    position: relative;
    /* Intrinsic geometry: a star is as big as a control, so it is easy to hit. */
    width: var(--control-md);
    height: var(--control-md);
    cursor: pointer;
    transition: scale var(--duration-slow) var(--ease-spring);
  }
  .stars[data-size='sm'] :global([data-slot='rating-item']) {
    width: var(--icon-md);
    height: var(--icon-md);
  }
  .stars[data-readonly] :global([data-slot='rating-item']) {
    cursor: default;
  }
  .stars:not([data-readonly]) :global([data-slot='rating-item']:hover) {
    scale: 1.1;
  }
  .stars :global([data-slot='rating-item']:has(:focus-visible)) {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
    border-radius: var(--radius-sm);
  }
  .glyph {
    display: block;
    position: relative;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .glyph :global(svg) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .glyph :global(.back) {
    color: var(--color-border-strong);
  }
  .glyph :global(.front) {
    color: var(--color-warning);
    fill: currentColor;
  }
</style>
