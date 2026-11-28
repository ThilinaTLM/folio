<!-- A quiet status chip (bottom centre): offline, or changes still on their way to the server. -->
<script lang="ts">
  import { Button, Spinner } from '#lib/components/index.ts';
  import { Alert } from '#lib/icons/index.ts';
  import { Icon } from '#lib/components/index.ts';
  import { store } from '#lib/store/index.ts';

  const pending = $derived(store.pendingCount);
</script>

{#if store.offline}
  <div class="chip" data-tone="warning" role="status">
    <Icon icon={Alert} size="sm" />
    <span
      >Offline: showing your last saved copy.{pending
        ? ` ${pending} change${pending === 1 ? '' : 's'} not sent.`
        : ''}</span
    >
    <Button size="sm" variant="ghost" onclick={() => store.revalidate()}>Retry</Button>
  </div>
{:else if store.busy && pending > 0}
  <div class="chip" role="status">
    <Spinner />
    <span>Saving {pending === 1 ? 'a change' : `${pending} changes`}…</span>
  </div>
{/if}

<style>
  .chip {
    position: fixed;
    inset-block-end: var(--space-4);
    inset-inline: 0;
    z-index: var(--z-sticky);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: max-content;
    max-width: calc(100vw - var(--space-8));
    margin-inline: auto;
    padding: var(--space-1) var(--space-3);
    font: var(--type-caption);
    color: var(--color-fg-muted);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    box-shadow: var(--shadow-md);
    pointer-events: auto;
  }
  /* "Saving" only shows when a write takes a moment */
  .chip:not([data-tone]) {
    animation: chip-in 0.15s ease-out 0.8s backwards;
  }
  @keyframes chip-in {
    from {
      opacity: 0;
    }
  }
  .chip[data-tone='warning'] {
    color: var(--color-warning);
  }
</style>
