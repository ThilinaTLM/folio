<!-- Sortable `<th>` for Table: a button with an arrow showing the current direction. Sorting itself is yours. -->
<script lang="ts">
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    label,
    sort = null,
    onsort,
    align,
    children,
  }: {
    label?: string;
    /** Current direction of this column, or null when the table is sorted by another column. */
    sort?: 'asc' | 'desc' | null;
    onsort?: () => void;
    /** `end` for numeric columns. */
    align?: 'end' | 'center';
    children?: Snippet;
  } = $props();
</script>

<th
  scope="col"
  data-sortable
  data-align={align}
  aria-sort={sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : undefined}
>
  <button type="button" data-slot="table-sort" data-sorted={sort ? '' : undefined} onclick={() => onsort?.()}>
    {#if children}{@render children()}{:else}{label}{/if}
    <Icon icon={sort === 'asc' ? ArrowUp : sort === 'desc' ? ArrowDown : ChevronsUpDown} size="sm" />
  </button>
</th>
