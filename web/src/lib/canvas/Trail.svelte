<!--
  Where something lives, as icons: each folder above it is a Tool (its name and path in the tooltip).
    <Trail item={file} />            all ancestors, root first
-->
<script lang="ts">
  import ItemIcon from '#lib/app/ItemIcon.svelte';
  import { store, type Item } from '#lib/mock/index.ts';
  import Tool from './Tool.svelte';

  let { item, side = 'bottom', size = 'sm' }: { item: Item; side?: 'top' | 'bottom'; size?: 'sm' | 'md' } = $props();

  const chain = $derived(store.ancestors(item).filter((f) => f.id !== item.id));
</script>

<nav class="trail" aria-label="Location">
  {#each chain as f (f.id)}
    <Tool label={f.id === store.rootId ? 'My files' : f.name} hint={store.pathOf(f)} href={store.hrefOf(f)} {side} {size}>
      {#snippet glyph()}<ItemIcon item={f} size={size === 'sm' ? 16 : 20} />{/snippet}
    </Tool>
  {/each}
</nav>

<style>
  .trail {
    display: inline-flex;
    align-items: center;
  }
  .trail > :global(.tool:not(:last-child))::after {
    content: '';
    position: absolute;
    right: -2px;
    width: 4px;
    height: 1.5px;
    background: var(--color-border-strong);
  }
</style>
