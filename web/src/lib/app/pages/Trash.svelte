<script lang="ts">
  import { onMount } from 'svelte';
  import { Confirm, Sheet, Tool, type ConfirmRequest } from '#lib/canvas/index.ts';
  import { Restore, Trash } from '#lib/icons/index.ts';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Button, EmptyState, Icon, Table } from '#lib/components/index.ts';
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
  function askDelete(e: TrashEntry, anchor: Element) {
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
      side="bottom"
      disabled={!entries.length}
      onclick={(e) => askEmpty(e.currentTarget as Element)}
    />
  {/snippet}
  <div class="page">
    {#if entries.length}
      <Table aria-label="Trashed items">
        <thead>
          <tr
            ><th scope="col">Name</th><th scope="col">Original location</th><th scope="col"
              >Deleted</th
            ><th scope="col"><span class="visually-hidden">Actions</span></th></tr
          >
        </thead>
        <tbody>
          {#each entries as e (e.item.id)}
            <tr>
              <td class="name">
                <div class="cell">
                  <ItemIcon item={e.item} size={20} />
                  <span>{e.item.name}</span>
                  {#if e.count > 1}<span class="count">+{e.count - 1} inside</span>{/if}
                </div>
              </td>
              <td data-mono data-muted>{e.originalPath}</td>
              <td data-muted title={formatDateTime(e.item.deletedAt!)}
                >{relativeTime(e.item.deletedAt!)}</td
              >
              <td data-align="end">
                <Button size="sm" variant="ghost" icon={Restore} onclick={() => restore(e)}
                  >Restore</Button
                >
                <Button
                  size="sm"
                  variant="ghost"
                  icon={Trash}
                  onclick={(ev) => askDelete(e, ev.currentTarget as Element)}>Delete forever</Button
                >
              </td>
            </tr>
          {/each}
        </tbody>
      </Table>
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
    gap: var(--space-6);
  }
  .name {
    width: 100%;
    color: var(--color-fg);
    font: var(--type-label);
  }
  .cell {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .count {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }

  /* Phones: the original location is for wider screens */
  @media (max-width: 640px) {
    .page :global(:is(th, td):nth-child(2)) {
      display: none;
    }
  }
</style>
