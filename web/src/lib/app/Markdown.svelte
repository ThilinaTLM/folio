<!--
  Renders Markdown: GFM, highlighted code, KaTeX (`trust: false`) and Mermaid (`securityLevel: 'strict'`),
  both lazy-loaded; every HTML string is sanitized with DOMPurify after rendering (docs/architecture/security.md).
  Styled by `.prose` in components.css plus the token-driven rules below.
-->
<script lang="ts">
  import { enhance, renderMarkdown } from './viewers/markdown-render.ts';
  import { frontMatter, properties } from './viewers/markdown-front.ts';
  import { toggleTask } from './viewers/markdown-tasks.ts';

  let {
    source,
    class: className = '',
    onedit,
    resolveAsset,
  }: {
    source: string;
    class?: string;
    /** A light edit: a task box was clicked, and this is the whole source with that one box flipped. Without it
        the boxes are read-only. */
    onedit?: (next: string) => void;
    /** Where a relative image path (`./x.png`) lives, as a URL the page can load; undefined when it is not found. */
    resolveAsset?: (path: string) => Promise<string | undefined>;
  } = $props();

  const html = $derived(renderMarkdown(source));
  /** Front matter is shown as plain text (never as markup) above the page. */
  const meta = $derived.by(() => {
    const fm = frontMatter(source);
    return fm ? properties(fm.yaml) : [];
  });
  let root: HTMLDivElement;

  $effect(() => {
    void html;
    let stale = false;
    // {@html} has just been applied to the DOM when effects run.
    void enhance(root, () => stale);
    for (const img of root.querySelectorAll<HTMLImageElement>('img[data-asset]')) {
      const path = img.dataset.asset ?? '';
      void resolveAsset?.(path).then((url) => {
        if (!stale && url) img.src = url;
      });
    }
    if (onedit) {
      for (const box of root.querySelectorAll<HTMLInputElement>('input[data-task]')) {
        box.disabled = false;
        box.setAttribute('aria-label', 'Task');
      }
    }
    return () => (stale = true);
  });

  function onchange(e: Event) {
    const box = e.target;
    if (!onedit || !(box instanceof HTMLInputElement) || !box.hasAttribute('data-task')) return;
    const all = [...root.querySelectorAll<HTMLInputElement>('input[data-task]')];
    const next = toggleTask(source, all.indexOf(box), box.checked);
    if (next === null)
      box.checked = !box.checked; // the source has no such box: leave it as it was
    else onedit(next);
  }
</script>

{#if meta.length}
  <dl class="props" aria-label="Properties">
    {#each meta as p (p.key)}
      <dt>{p.key}</dt>
      <dd>{p.value}</dd>
    {/each}
  </dl>
{/if}
<div class="prose md {className}" bind:this={root} {onchange}>{@html html}</div>

<style>
  .props {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--space-1) var(--space-4);
    margin: 0 0 var(--space-4);
    padding: var(--space-3) var(--space-4);
    max-width: var(--width-reading);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    font: var(--type-caption);
  }
  .props dt {
    color: var(--color-fg-subtle);
    font-family: var(--font-mono);
  }
  .props dd {
    margin: 0;
    color: var(--color-fg-muted);
    overflow-wrap: anywhere;
  }
  :global(.md) :global(.hljs-comment),
  :global(.md) :global(.hljs-quote) {
    color: var(--color-fg-subtle);
    font-style: italic;
  }
  :global(.md) :global(.hljs-keyword),
  :global(.md) :global(.hljs-selector-tag),
  :global(.md) :global(.hljs-literal),
  :global(.md) :global(.hljs-built_in),
  :global(.md) :global(.hljs-name) {
    color: var(--color-accent-text);
  }
  :global(.md) :global(.hljs-string),
  :global(.md) :global(.hljs-addition),
  :global(.md) :global(.hljs-regexp) {
    color: var(--color-success);
  }
  :global(.md) :global(.hljs-number),
  :global(.md) :global(.hljs-symbol),
  :global(.md) :global(.hljs-attr),
  :global(.md) :global(.hljs-attribute),
  :global(.md) :global(.hljs-bullet) {
    color: var(--color-warning);
  }
  :global(.md) :global(.hljs-title),
  :global(.md) :global(.hljs-section),
  :global(.md) :global(.hljs-type),
  :global(.md) :global(.hljs-class .hljs-title),
  :global(.md) :global(.hljs-variable),
  :global(.md) :global(.hljs-template-variable) {
    color: var(--color-info);
  }
  :global(.md) :global(.hljs-deletion) {
    color: var(--color-danger);
  }
  :global(.md) :global(.hljs-emphasis) {
    font-style: italic;
  }
  :global(.md) :global(.hljs-strong) {
    font-weight: var(--weight-strong);
  }
  :global(.md) :global(.math-block) {
    overflow-x: auto;
    margin-block: var(--space-4);
  }
  :global(.md) :global(.mermaid-box) {
    display: grid;
    justify-items: center;
    padding: var(--space-4);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    overflow-x: auto;
  }
  :global(.md) :global(.mermaid-box[data-mermaid] pre),
  :global(.md) :global(.mermaid-box[data-mermaid-error] pre) {
    margin: 0;
    padding: 0;
    background: none;
    border: 0;
    color: var(--color-fg-subtle);
  }
  :global(.md) :global(.mermaid-box[data-mermaid-error]) {
    justify-items: stretch;
    border-color: var(--color-danger);
  }
  :global(.md) :global(.mermaid-box[data-mermaid-error])::before {
    content: 'Mermaid error: ' attr(data-mermaid-error);
    font: var(--type-label);
    color: var(--color-danger);
    margin-bottom: var(--space-2);
  }
  :global(.md) :global(.mermaid-box svg) {
    max-width: 100%;
    height: auto;
  }
</style>
