<!-- Same page for unknown, expired, revoked and trashed links: reveals nothing (security.md, Share links). -->
<script lang="ts">
  import { FileQuestion } from '#lib/icons/index.ts';
  import { EmptyState } from '#lib/components/index.ts';
  import LogoMark from '#lib/components/LogoMark.svelte';
  import Wordmark from '#lib/components/Wordmark.svelte';
</script>

<svelte:head>
  <title>Not found · folio</title>
</svelte:head>

<div class="page">
  <header><LogoMark size={20} /><Wordmark /></header>
  <main>
    <EmptyState
      icon={FileQuestion}
      title="This link doesn’t work"
      description="It may have expired, been turned off, or never existed. Ask the person who sent it for a new link."
    />
  </main>
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-8);
  }
  main {
    display: grid;
    flex: 1;
    place-items: center;
    padding: var(--space-8);
  }
</style>
