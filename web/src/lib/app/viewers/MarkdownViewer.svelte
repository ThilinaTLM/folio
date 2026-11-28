<!--
  Rendered Markdown (marked + DOMPurify, `.prose`). Mermaid blocks render as a placeholder box.
-->
<script lang="ts">
  import DOMPurify from 'dompurify';
  import { Marked, type Tokens } from 'marked';

  let { source }: { source: string } = $props();

  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

  const md = new Marked({
    gfm: true,
    renderer: {
      code: ({ text, lang }: Tokens.Code) =>
        lang === 'mermaid' ? `<div class="mermaid-box"><div class="mermaid-box-label">Mermaid diagram</div><pre>${esc(text)}</pre></div>` : false,
    },
  });
  const html = $derived(DOMPurify.sanitize(md.parse(source, { async: false })));
</script>

<div class="md-view">
  <div class="prose md-content">{@html html}</div>
</div>

<style>
  .md-view {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: var(--space-6);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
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
  .md-content {
    max-width: var(--width-reading);
  }
  .md-content :global(.mermaid-box) {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-4);
    background: var(--color-bg-subtle);
    border: 1px dashed var(--color-border-strong);
    border-radius: var(--radius-lg);
  }
  .md-content :global(.mermaid-box-label) {
    font: var(--type-label);
    color: var(--color-kind-drawio);
  }
  .md-content :global(.mermaid-box pre) {
    margin: 0;
    padding: 0;
    background: none;
    border: 0;
    max-height: calc(var(--control-md) * 3);
    overflow: hidden;
    color: var(--color-fg-subtle);
  }
</style>
