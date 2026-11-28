<!--
  Rendered Markdown in a card (`Markdown`: GFM, highlighting, Mermaid, KaTeX; sanitized).
  Pure: `source` in, nothing out.
-->
<script lang="ts">
  import Markdown from '#lib/app/Markdown.svelte';

  let { source }: { source: string } = $props();
</script>

<div class="md-view">
  <Markdown class="md-content" {source} />
</div>

<style>
  .md-view {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: var(--space-6);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    box-shadow: var(--shadow-md);
    max-height: 100%; /* the card scrolls itself inside the file page */
    overflow: auto;
  }
  /* Inside a frame that already is the card (a canvas Sheet): no second frame, the sheet scrolls. */
  :global([data-bare]) .md-view {
    padding: 0;
    background: none;
    border: 0;
    box-shadow: none;
    max-height: none;
    overflow: visible;
  }
  .md-view :global(.md-content) {
    max-width: var(--width-reading);
  }
</style>
