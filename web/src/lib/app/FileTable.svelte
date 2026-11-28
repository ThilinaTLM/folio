<!-- Sortable table of items in labelled groups (Pinned / Folders / Files). Rows are ItemRow. -->
<script lang="ts">
  import { SortHeader, Table } from '#lib/components/index.ts';
  import type { Item, SortDir, SortKey } from '#lib/mock/index.ts';
  import ItemRow from './ItemRow.svelte';

  let {
    groups,
    sort,
    onsort,
    label = 'Files',
  }: {
    groups: { label?: string; items: Item[] }[];
    sort: { key: SortKey; dir: SortDir };
    onsort: (key: SortKey) => void;
    label?: string;
  } = $props();

  const columns: { key: SortKey; label: string; align?: 'end' }[] = [
    { key: 'name', label: 'Name' },
    { key: 'kind', label: 'Kind' },
    { key: 'size', label: 'Size', align: 'end' },
    { key: 'updated', label: 'Modified' },
  ];
</script>

<Table plain role="grid" aria-label={label} aria-multiselectable="true">
  <thead>
    <tr>
      {#each columns as col (col.key)}
        <SortHeader
          label={col.label}
          align={col.align}
          sort={sort.key === col.key ? sort.dir : null}
          onsort={() => onsort(col.key)}
        />
      {/each}
      <th scope="col"><span class="visually-hidden">Actions</span></th>
    </tr>
  </thead>
  {#each groups as group (group.label)}
    {#if group.items.length}
      <tbody>
        {#if group.label}
          <tr class="group"><th scope="colgroup" colspan="5">{group.label}</th></tr>
        {/if}
        {#each group.items as item (item.id)}
          <ItemRow {item} />
        {/each}
      </tbody>
    {/if}
  {/each}
</Table>

<style>
  .group th {
    padding: var(--space-4) var(--space-2) var(--space-1);
    font: var(--type-caption);
    font-weight: var(--weight-strong);
    color: var(--color-fg-subtle);
    text-align: start;
  }
</style>
