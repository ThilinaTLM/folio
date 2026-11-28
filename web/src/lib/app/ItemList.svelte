<!-- Flat list of items with their folder path (Recent, Search results). Right-click opens the item menu. -->
<script lang="ts">
  import Bot from '@lucide/svelte/icons/bot';
  import { Icon } from '#lib/components/index.ts';
  import { store, type Item } from '#lib/mock/index.ts';
  import { itemMenu, runItemAction } from './actions.ts';
  import ContextMenu from './ContextMenu.svelte';
  import { kindName, relativeTime } from './format.ts';
  import ItemIcon from './ItemIcon.svelte';

  let { items, label }: { items: Item[]; label: string } = $props();
  let ctxMenu: ContextMenu;
  const dir = (item: Item) => store.pathOf(item).replace(/\/[^/]*$/, '') || '/';
</script>

<ul class="items" aria-label={label}>
  {#each items as item (item.id)}
    <li oncontextmenu={(e) => ctxMenu.show(e, itemMenu([item]), (v) => runItemAction(v, [item]))}>
      <a href={store.hrefOf(item)}>
        <ItemIcon {item} size={20} />
        <span class="name">{item.name}</span>
        <span class="path">{dir(item)}</span>
        <span class="kind">{kindName(item)}</span>
        <span class="by">
          {#if store.isAgent(item.updatedBy)}<Icon icon={Bot} size="sm" />{/if}
          {store.actorName(item.updatedBy)}
        </span>
        <span class="when">{relativeTime(item.updatedAt)}</span>
      </a>
    </li>
  {/each}
</ul>
<ContextMenu bind:this={ctxMenu} />

<style>
  .items {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  a {
    display: grid;
    grid-template-columns: var(--icon-md) minmax(0, 2fr) minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr);
    align-items: center;
    gap: var(--space-3);
    height: var(--control-md);
    padding-inline: var(--space-2);
    font: var(--type-ui);
    color: var(--color-fg-muted);
    text-decoration: none;
    border-radius: var(--radius-md);
  }
  a:hover {
    background: var(--color-surface-hover);
  }
  .name {
    overflow: hidden;
    font: var(--type-label);
    color: var(--color-fg);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .path {
    overflow: hidden;
    font: var(--type-code);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .by {
    display: inline-flex;
    gap: var(--space-1);
    align-items: center;
    overflow: hidden;
    white-space: nowrap;
  }
  .when {
    text-align: end;
    font: var(--type-caption);
  }
  @media (max-width: 900px) {
    a {
      grid-template-columns: var(--icon-md) minmax(0, 1fr) auto;
    }
    .path,
    .kind,
    .by {
      display: none;
    }
  }
</style>
