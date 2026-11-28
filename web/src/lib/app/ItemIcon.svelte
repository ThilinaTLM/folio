<script lang="ts">
  import { FileIcon, FolderIcon } from '#lib/components/index.ts';
  import { store, type Item } from '#lib/store/index.ts';

  let { item, size = 20 }: { item: Item; size?: 16 | 20 | 24 | 32 | 48 } = $props();
</script>

{#if item.type === 'folder'}
  <FolderIcon
    {size}
    color={item.color}
    emoji={item.icon}
    filled={store.count(item.id) > 0}
    shared={store.sharesOf(item.id).length > 0}
    pinned={!!item.pinnedAt}
  />
{:else}
  <FileIcon {size} kind={item.kind} name={item.name} />
{/if}
