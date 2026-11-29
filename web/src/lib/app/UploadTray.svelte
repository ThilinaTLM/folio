<!-- Transfers in flight (uploads are not optimistic): name, progress, and a retry-free "failed" line. Bottom left. -->
<script lang="ts">
  import { Close } from '#lib/icons/index.ts';
  import { IconButton, Progress } from '#lib/components/index.ts';
  import { uploads } from '#lib/store/upload.svelte.ts';
  import { formatSize } from './format.ts';

  const items = $derived(uploads.items);
  // Finished uploads fade out of the list after a moment.
  $effect(() => {
    if (!items.some((i) => i.status === 'done')) return;
    const t = setTimeout(() => uploads.clearDone(), 3000);
    return () => clearTimeout(t);
  });
</script>

{#if items.length}
  <section class="tray" aria-label="Uploads">
    {#each items as item (item.id)}
      <div class="row" data-status={item.status}>
        <div class="text">
          <span class="name">{item.name}</span>
          <span class="state">
            {#if item.status === 'failed'}{item.error ?? 'Failed'}
            {:else if item.status === 'done'}Uploaded
            {:else if item.status === 'queued'}Waiting…
            {:else}{formatSize(item.loaded)} of {formatSize(item.total)}{/if}
          </span>
          {#if item.status === 'uploading' || item.status === 'queued'}
            <Progress
              size="sm"
              aria-label="Uploading {item.name}"
              value={item.status === 'queued' || !item.total
                ? null
                : Math.min(100, (item.loaded / item.total) * 100)}
            />
          {/if}
        </div>
        {#if item.status === 'failed' || item.status === 'done'}
          <IconButton
            size="sm"
            icon={Close}
            label="Dismiss"
            onclick={() => uploads.dismiss(item.id)}
          />
        {/if}
      </div>
    {/each}
  </section>
{/if}

<style>
  .tray {
    position: fixed;
    inset-block-end: var(--space-4);
    inset-inline-start: var(--space-4);
    z-index: var(--z-sticky);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: min(22rem, calc(100vw - var(--space-8)));
    padding: var(--space-3);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    box-shadow: var(--shadow-float);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }
  .name {
    overflow: hidden;
    font: var(--type-label);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .state {
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  .row[data-status='failed'] .state {
    color: var(--color-danger);
  }
</style>
