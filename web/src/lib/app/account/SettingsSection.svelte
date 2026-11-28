<!-- Title + description, then the content. Used by every settings page. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    description,
    actions,
    children,
  }: { title: string; description?: string; actions?: Snippet; children: Snippet } = $props();
</script>

<svelte:head><title>{title} · Settings · folio</title></svelte:head>

<section>
  <header>
    <div>
      <h2>{title}</h2>
      {#if description}<p>{description}</p>{/if}
    </div>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </header>
  <div class="body">{@render children()}</div>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
  }
  h2 {
    margin: 0;
    font: var(--type-heading);
  }
  p {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
</style>
