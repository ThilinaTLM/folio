<!--
  Rendered Markdown in a card (`Markdown`: GFM, highlighting, Mermaid, KaTeX; sanitized; front matter as a small
  properties block; relative images through `resolveAsset`).
  Pure: `source` in. With `onedit`, task boxes are clickable: it receives the whole source with that one box flipped
  (a light edit; the host decides whether that starts a draft).
  `measure="document"` (a page of its own, the public share page): a wider centred column, and wide blocks (tables,
  code, diagrams) grow out of it up to --width-wide, as far as their content needs.
-->
<script lang="ts">
  import Markdown from '#lib/app/Markdown.svelte';

  let {
    source,
    onedit,
    resolveAsset,
    measure = 'reading',
  }: {
    source: string;
    /** `reading`: the reading measure, left-aligned in its card. `document`: a centred, wider page. */
    measure?: 'reading' | 'document';
    onedit?: (next: string) => void;
    resolveAsset?: (path: string) => Promise<string | undefined>;
  } = $props();
</script>

<div class="md-view" data-measure={measure}>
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
  /* A document page: every block on a centred column; wide blocks grow out of it to fit their content. */
  .md-view[data-measure='document'] :global(.md-content) {
    max-width: none;
  }
  .md-view[data-measure='document'] :global(.md-content > *),
  .md-view[data-measure='document'] :global(.props) {
    max-width: var(--width-document);
    margin-inline: auto;
  }
  .md-view[data-measure='document'] :global(.props) {
    width: 100%;
  }
  .md-view[data-measure='document'] :global(.md-content > :is(pre, .table-box, .mermaid-box)) {
    width: fit-content;
    min-width: min(100%, var(--width-document));
    max-width: min(100%, var(--width-wide));
  }
</style>
