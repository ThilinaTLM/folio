<script lang="ts">
  /** Which type style sets the size: the wordmark reuses the scale, it has none of its own. */
  let { size = 'heading' }: { size?: 'heading' | 'title' | 'display' } = $props();
</script>

<!-- Lowercase 'folio' in the display face, weight 800 (Playful direction). -->
<span class="wordmark" data-size={size}>folio</span>

<style>
  .wordmark {
    --wordmark-weight: 800; /* the wordmark is heavier than any type style */
    font: var(--type-heading);
    font-family: var(--font-display);
    font-weight: var(--wordmark-weight);
    letter-spacing: var(--tracking-display);
    line-height: 1;
    color: var(--color-fg);
  }
  .wordmark[data-size='title'] {
    font: var(--type-title);
    font-weight: var(--wordmark-weight);
    letter-spacing: var(--tracking-display);
    line-height: 1;
  }
  .wordmark[data-size='display'] {
    font: var(--type-display);
    font-weight: var(--wordmark-weight);
    letter-spacing: var(--tracking-display);
    line-height: 1;
  }
</style>
