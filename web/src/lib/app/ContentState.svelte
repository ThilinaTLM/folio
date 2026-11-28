<!-- What a file window shows while its content loads, or when loading failed (with a retry). -->
<script lang="ts">
  import { Button, EmptyState, Spinner } from '#lib/components/index.ts';
  import { Alert } from '#lib/icons/index.ts';

  let {
    name,
    error,
    onretry,
  }: {
    name: string;
    /** Set when the load failed. */
    error?: { message: string; code?: string } | null;
    onretry: () => void;
  } = $props();
</script>

{#if error}
  <div class="state" role="alert">
    <EmptyState
      title="Could not load {name}"
      description={error.code === 'network' ? 'You seem to be offline.' : error.message}
      icon={Alert}
    >
      {#snippet actions()}<Button variant="primary" onclick={onretry}>Try again</Button>{/snippet}
    </EmptyState>
  </div>
{:else}
  <div class="state" aria-busy="true">
    <Spinner size="md" label="Loading {name}" />
  </div>
{/if}

<style>
  .state {
    display: grid;
    place-items: center;
    min-height: 12rem;
    padding: var(--space-8);
    color: var(--color-fg-muted);
  }
</style>
