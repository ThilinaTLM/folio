<!--
  Renders Markdown: GFM, highlighted code, KaTeX (`trust: false`) and Mermaid (`securityLevel: 'strict'`),
  both lazy-loaded; every HTML string is sanitized with DOMPurify after rendering (docs/architecture/security.md).
  Styled by `.prose` in components.css plus the token-driven rules below.
-->
<script lang="ts">
  import { enhance, renderMarkdown } from './viewers/markdown-render.ts';

  let { source, class: className = '' }: { source: string; class?: string } = $props();

  const html = $derived(renderMarkdown(source));
  let root: HTMLDivElement;

  $effect(() => {
    void html;
    let stale = false;
    // {@html} has just been applied to the DOM when effects run.
    void enhance(root, () => stale);
    return () => (stale = true);
  });
</script>

<div class="prose md {className}" bind:this={root}>{@html html}</div>

<style>
  .md :global(.hljs-comment),
  .md :global(.hljs-quote) {
    color: var(--color-fg-subtle);
    font-style: italic;
  }
  .md :global(.hljs-keyword),
  .md :global(.hljs-selector-tag),
  .md :global(.hljs-literal),
  .md :global(.hljs-built_in),
  .md :global(.hljs-name) {
    color: var(--color-accent-text);
  }
  .md :global(.hljs-string),
  .md :global(.hljs-addition),
  .md :global(.hljs-regexp) {
    color: var(--color-success);
  }
  .md :global(.hljs-number),
  .md :global(.hljs-symbol),
  .md :global(.hljs-attr),
  .md :global(.hljs-attribute),
  .md :global(.hljs-bullet) {
    color: var(--color-warning);
  }
  .md :global(.hljs-title),
  .md :global(.hljs-section),
  .md :global(.hljs-type),
  .md :global(.hljs-class .hljs-title),
  .md :global(.hljs-variable),
  .md :global(.hljs-template-variable) {
    color: var(--color-info);
  }
  .md :global(.hljs-deletion) {
    color: var(--color-danger);
  }
  .md :global(.hljs-emphasis) {
    font-style: italic;
  }
  .md :global(.hljs-strong) {
    font-weight: var(--weight-strong);
  }
  .md :global(.math-block) {
    overflow-x: auto;
    margin-block: var(--space-4);
  }
  .md :global(.mermaid-box) {
    display: grid;
    justify-items: center;
    padding: var(--space-4);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    overflow-x: auto;
  }
  .md :global(.mermaid-box[data-mermaid] pre),
  .md :global(.mermaid-box[data-mermaid-error] pre) {
    margin: 0;
    padding: 0;
    background: none;
    border: 0;
    color: var(--color-fg-subtle);
  }
  .md :global(.mermaid-box[data-mermaid-error]) {
    justify-items: stretch;
    border-color: var(--color-danger);
  }
  .md :global(.mermaid-box[data-mermaid-error])::before {
    content: 'Mermaid error: ' attr(data-mermaid-error);
    font: var(--type-label);
    color: var(--color-danger);
    margin-bottom: var(--space-2);
  }
  .md :global(.mermaid-box svg) {
    max-width: 100%;
    height: auto;
  }
</style>
