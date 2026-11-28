<!-- Public auth pages (login, invite): logo, one card, a quiet footer note. No app chrome. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Card, LogoMark, Wordmark } from '#lib/components/index.ts';

  let {
    title,
    lead,
    children,
    note,
  }: { title: string; lead?: string; children: Snippet; note?: Snippet } = $props();
</script>

<svelte:head><title>{title} · folio</title></svelte:head>

<main>
  <a class="brand" href="/" aria-label="folio"><LogoMark size={40} /><Wordmark size="title" /></a>
  <div class="stack">
    <Card padding="panel">
      <div class="inner">
        <header>
          <h1>{title}</h1>
          {#if lead}<p>{lead}</p>{/if}
        </header>
        {@render children()}
      </div>
    </Card>
    {#if note}<p class="note">{@render note()}</p>{/if}
  </div>
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-8);
    min-height: 100dvh;
    padding: var(--space-8) var(--space-4);
    background: var(--color-bg);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    color: inherit;
    text-decoration: none;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: min(var(--width-form), 100%);
  }
  .inner {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  header {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  h1 {
    margin: 0;
    font: var(--type-display);
    letter-spacing: var(--tracking-display);
  }
  header p {
    margin: 0;
    color: var(--color-fg-muted);
  }
  .note {
    margin: 0;
    text-align: center;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
</style>
