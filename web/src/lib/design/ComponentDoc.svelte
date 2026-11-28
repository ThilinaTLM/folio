<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    note,
    imports,
    usedIn,
    id,
    children,
  }: {
    title: string;
    /** Short usage note. */
    note: string;
    /** The import line shown under the title. */
    imports: string;
    /** Where the app uses it: keeps the gallery honest (nothing here is unused). */
    usedIn?: string;
    id?: string;
    children: Snippet;
  } = $props();
</script>

<section {id} class="doc">
  <header class="doc-head">
    <h3>{title}</h3>
    <p>{note}</p>
    <code class="import">{imports}</code>
    {#if usedIn}<p class="used"><span>Used in</span> {usedIn}</p>{/if}
  </header>
  <div class="demo">{@render children()}</div>
</section>

<style>
  .doc {
    display: grid;
    grid-template-columns: minmax(0, var(--width-panel)) minmax(0, 1fr);
    gap: var(--space-6);
    align-items: start;
    scroll-margin-top: calc(var(--control-md) + var(--space-8));
  }
  .doc-head {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    position: sticky;
    top: calc(var(--control-md) + var(--space-8));
  }
  h3 {
    font: var(--type-heading);
  }
  p {
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .used {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .used span {
    font-weight: var(--weight-strong);
    color: var(--color-fg-muted);
  }
  .import {
    display: block;
    padding: var(--space-2) var(--space-3);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-sm);
    box-shadow: inset 0 1px 0 var(--color-edge);
    font: var(--type-caption);
    color: var(--color-fg-muted);
    overflow-wrap: anywhere;
  }
  .demo {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    min-width: 0;
    padding: var(--space-6);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    box-shadow: var(--shadow-sm);
  }
  @media (max-width: 1100px) {
    .doc {
      grid-template-columns: 1fr;
    }
    .doc-head {
      position: static;
    }
  }
</style>
