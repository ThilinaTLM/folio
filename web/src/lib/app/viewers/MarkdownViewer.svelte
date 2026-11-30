<!--
  Rendered Markdown in a card (`Markdown`: GFM, highlighting, Mermaid, KaTeX; sanitized; front matter as a small
  properties block; relative images through `resolveAsset`).
  Pure: `source` in. With `onedit`, task boxes are clickable: it receives the whole source with that one box flipped
  (a light edit; the host decides whether that starts a draft).
-->
<script lang="ts">
  import Markdown from '#lib/app/Markdown.svelte';

  let {
    source,
    onedit,
    resolveAsset,
  }: {
    source: string;
    onedit?: (next: string) => void;
    resolveAsset?: (path: string) => Promise<string | undefined>;
  } = $props();
</script>

<div class="md-view">
  <Markdown class="md-content" {source} {onedit} {resolveAsset} />
</div>

<style>
  .md-view {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: var(--space-6);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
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
