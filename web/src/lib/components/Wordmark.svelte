<script lang="ts">
  /** Which type style sets the size: the wordmark reuses the scale, it has none of its own. */
  let { size = 'heading' }: { size?: 'heading' | 'title' | 'display' } = $props();
</script>

<!-- Lowercase 'folio' in the display serif, at the weight of the titles (Quiet Paper direction). -->
<span class="wordmark" data-size={size}>folio</span>

<style>
  .wordmark {
    font: var(--type-heading);
    font-family: var(--font-display);
    letter-spacing: var(--tracking-display);
    line-height: 1;
    color: var(--color-fg);
  }
  .wordmark[data-size='title'] {
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
    line-height: 1;
  }
  .wordmark[data-size='display'] {
    font: var(--type-display);
    letter-spacing: var(--tracking-display);
    line-height: 1;
  }
</style>
