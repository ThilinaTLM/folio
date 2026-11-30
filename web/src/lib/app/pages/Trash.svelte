<script lang="ts">
  import { onMount } from 'svelte';
  import {
    Confirm,
    Row,
    Rows,
    Sheet,
    Tool,
    type ConfirmRequest,
    type FlyoutAnchor,
  } from '#lib/canvas/index.ts';
  import { anchorFor } from '#lib/app/ui.svelte.ts';
  import { Restore, Trash } from '#lib/icons/index.ts';
  import { toast } from '@ui-sdk/svelte/toast';
  import { EmptyState, Icon } from '#lib/components/index.ts';
  import { formatDateTime, plural, relativeTime } from '#lib/app/format.ts';
  import ItemIcon from '#lib/app/ItemIcon.svelte';
  import { store, type TrashEntry } from '#lib/store/index.ts';

  const entries = $derived(store.trashEntries());
  let loadError = $state('');
  onMount(() => {
    store
      .loadTrash()
      .catch((e) => (loadError = e instanceof Error ? e.message : 'Could not load the trash'));
  });
  let ask = $state<ConfirmRequest | null>(null);

  function askEmpty(anchor: Element) {
    ask = {
      anchor,
      side: 'bottom',
      align: 'end',
      message: `${plural(entries.length, 'item')} will be deleted permanently. This can’t be undone.`,
      confirmLabel: 'Empty trash',
      run: () => void store.emptyTrash().done.then((ok) => ok && toast('Trash emptied')),
    };
  }
  function askDelete(e: TrashEntry, anchor: FlyoutAnchor) {
    ask = {
      anchor,
      side: 'bottom',
      align: 'end',
      message: `Delete “${e.item.name}” forever? This can’t be undone.`,
      confirmLabel: 'Delete forever',
      run: () => void store.deleteForever(e.item).then((ok) => ok && toast('Deleted forever')),
    };
  }

  function restore(e: TrashEntry) {
    void store.restore(e.item).then((ok) => ok && toast(`Restored “${e.item.name}”`));
  }
</script>

<svelte:head><title>Trash · folio</title></svelte:head>

<Sheet title="Trash" size="wide">
  {#snippet glyph()}<Icon icon={Trash} size="sm" />{/snippet}
  {#snippet actions()}
    <Tool
      icon={Trash}
      label="Empty trash"
      hint="Delete everything here for good"
      tone="danger"
      size="sm"
      side="bottom"
      disabled={!entries.length}
      onclick={(e) => askEmpty(e.currentTarget as Element)}
    />
  {/snippet}
  <div class="page">
    {#if entries.length}
      <Rows label="Trashed items" note="Items here are deleted for good after 30 days.">
        {#each entries as e (e.item.id)}
          <Row
            name={e.item.name}
            meta={e.count > 1 ? `${e.originalPath} · +${e.count - 1} inside` : e.originalPath}
            mono
            aside={relativeTime(e.item.deletedAt!)}
            title="Deleted {formatDateTime(e.item.deletedAt!)}"
            menu={[
              { value: 'restore', label: 'Restore', icon: Restore },
              { type: 'separator' },
              { value: 'delete', label: 'Delete forever', icon: Trash, danger: true },
            ]}
            onAction={(v) => (v === 'restore' ? restore(e) : askDelete(e, anchorFor()))}
          >
            {#snippet lead()}<ItemIcon item={e.item} size={20} />{/snippet}
            {#snippet actions()}
              <Tool
                icon={Restore}
                label="Restore"
                hint="Back to {e.originalPath}"
                size="sm"
                side="bottom"
                onclick={() => restore(e)}
              />
            {/snippet}
          </Row>
        {/each}
      </Rows>
    {:else if !store.trashLoaded}
      <EmptyState
        title={loadError ? 'Could not load the trash' : 'Loading…'}
        description={loadError}
      />
    {:else}
      <EmptyState
        title="Trash is empty"
        description="Deleted files and folders wait here before they are removed."
      />
    {/if}
  </div>
</Sheet>
<Confirm bind:request={ask} />

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
