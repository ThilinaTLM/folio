<script lang="ts">
  import { Sheet, Tool } from '#lib/canvas/index.ts';
  import ArchiveRestore from '@lucide/svelte/icons/archive-restore';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Button, ConfirmDialog, EmptyState, Icon, Table } from '#lib/components/index.ts';
  import { formatDateTime, plural, relativeTime } from '#lib/app/format.ts';
  import ItemIcon from '#lib/app/ItemIcon.svelte';
  import { store, type TrashEntry } from '#lib/mock/index.ts';

  const entries = $derived(store.trashEntries());
  let confirmEmpty = $state(false);
  let confirmOne = $state(false);
  let target = $state<TrashEntry | null>(null);

  function restore(e: TrashEntry) {
    store.restore(e.item);
    toast(`Restored “${e.item.name}”`);
  }
</script>

<svelte:head><title>Trash · folio</title></svelte:head>

<Sheet title="Trash" size="wide">
  {#snippet glyph()}<Icon icon={Trash2} size="sm" />{/snippet}
  {#snippet actions()}
    <Tool icon={Trash2} label="Empty trash" hint="Delete everything here for good" tone="danger" side="bottom" disabled={!entries.length} onclick={() => (confirmEmpty = true)} />
  {/snippet}
<div class="page">

  {#if entries.length}
    <Table aria-label="Trashed items">
      <thead>
        <tr><th scope="col">Name</th><th scope="col">Original location</th><th scope="col">Deleted</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr>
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
            <td data-muted title={formatDateTime(e.item.deletedAt!)}>{relativeTime(e.item.deletedAt!)}</td>
            <td data-align="end">
              <Button size="sm" variant="ghost" icon={ArchiveRestore} onclick={() => restore(e)}>Restore</Button>
              <Button size="sm" variant="ghost" icon={Trash2} onclick={() => { target = e; confirmOne = true; }}>Delete forever</Button>
            </td>
          </tr>
        {/each}
      </tbody>
    </Table>
  {:else}
    <EmptyState title="Trash is empty" description="Deleted files and folders wait here before they are removed." />
  {/if}
</div>

</Sheet>
<ConfirmDialog
  bind:open={confirmEmpty}
  tone="danger"
  title="Empty trash?"
  description="{plural(entries.length, 'item')} will be deleted permanently. This can't be undone."
  confirmLabel="Empty trash"
  onconfirm={() => { store.emptyTrash(); toast('Trash emptied'); }}
/>
<ConfirmDialog
  bind:open={confirmOne}
  tone="danger"
  title="Delete “{target?.item.name ?? ''}” forever?"
  description="This can't be undone."
  confirmLabel="Delete forever"
  onconfirm={() => { if (target) store.deleteForever(target.item); toast('Deleted forever'); }}
/>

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
</style>
