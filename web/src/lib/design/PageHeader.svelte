<script lang="ts">
  import type { Snippet } from 'svelte';

  let { title, lead, children }: { title: string; lead?: string; children?: Snippet } = $props();
</script>

<svelte:head><title>{title} · folio design system</title></svelte:head>

<header class="page-header">
  <h1>{title}</h1>
  {#if lead}<p class="lead">{lead}</p>{/if}
  {@render children?.()}
</header>

<style>
  .page-header {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  h1 {
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
  }
  .lead {
    max-width: var(--width-reading);
    font: var(--type-body);
    color: var(--color-fg-muted);
  }
</style>
