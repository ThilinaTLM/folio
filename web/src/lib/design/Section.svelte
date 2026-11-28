<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    description,
    id,
    children,
  }: { title: string; description?: string; id?: string; children: Snippet } = $props();
</script>

<section {id} class="section">
  <div class="section-head">
    <h2>{title}</h2>
    {#if description}<p>{description}</p>{/if}
  </div>
  {@render children()}
</section>

<style>
  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    scroll-margin-top: calc(var(--control-md) + var(--space-8));
  }
  .section-head {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding-bottom: var(--space-2);
    border-bottom: 1px solid var(--color-border);
  }
  h2 {
    font: var(--type-heading);
  }
  p {
    color: var(--color-fg-muted);
    max-width: var(--width-reading);
  }
</style>
