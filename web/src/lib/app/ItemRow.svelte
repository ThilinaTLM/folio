<!-- One table row for a file or folder. Needs a ListContext (see list-context.ts). -->
<script lang="ts">
  import Bot from '@lucide/svelte/icons/bot';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Link from '@lucide/svelte/icons/link';
  import Pin from '@lucide/svelte/icons/pin';
  import { Menu, Icon } from '#lib/components/index.ts';
  import { store, type Item } from '#lib/mock/index.ts';
  import { itemMenu, runItemAction } from './actions.ts';
  import { dnd, dragEnd, dragLeave, dragOver, dragStart, drop } from './dnd.svelte.ts';
  import { formatSize, kindName, relativeTime } from './format.ts';
  import ItemIcon from './ItemIcon.svelte';
  import { getListContext } from './list-context.ts';
  import RenameInput from './RenameInput.svelte';

  let { item }: { item: Item } = $props();
  const ctx = getListContext();

  const selected = $derived(ctx.selection.has(item.id));
  const renaming = $derived(ctx.renamingId() === item.id);
  const folder = $derived(item.type === 'folder' ? item : null);
  const targets = $derived(selected ? ctx.selected() : [item]);

  function select(e: MouseEvent) {
    ctx.selection.click(item.id, e, ctx.order());
  }
  function onlink(e: MouseEvent) {
    // Pointer clicks select; keyboard activation (detail 0) and double-clicks open.
    if (e.detail > 0 && !e.defaultPrevented) e.preventDefault();
  }
</script>

<tr
  data-item={item.id}
  data-selected={selected ? '' : undefined}
  data-cursor={ctx.selection.cursor === item.id ? '' : undefined}
  data-drop={folder && dnd.over === item.id ? '' : undefined}
  aria-selected={selected}
  draggable={ctx.draggable && !renaming}
  onclick={select}
  ondblclick={() => ctx.open(item)}
  oncontextmenu={(e) => {
    if (!selected) ctx.selection.set(item.id);
    ctx.contextmenu(e, item);
  }}
  ondragstart={(e) => {
    if (!selected) ctx.selection.set(item.id);
    dragStart(e, ctx.selected());
  }}
  ondragend={dragEnd}
  ondragover={folder ? (e) => dragOver(e, folder) : undefined}
  ondragleave={folder ? () => dragLeave(folder) : undefined}
  ondrop={folder ? (e) => drop(e, folder) : undefined}
>
  <td class="name">
    <div class="cell">
      <span class="icon"><ItemIcon {item} size={20} /></span>
      {#if renaming}
        <RenameInput value={item.name} oncommit={(n) => ctx.rename(item, n)} oncancel={ctx.cancelRename} />
      {:else}
        <a href={store.hrefOf(item)} onclick={onlink} draggable="false" tabindex="-1">{item.name}</a>
      {/if}
      {#if item.pinnedAt}<span class="mark" title="Pinned"><Icon icon={Pin} size="sm" label="Pinned" /></span>{/if}
      {#if store.sharesOf(item.id).length}<span class="mark" title="Shared with a link"><Icon icon={Link} size="sm" label="Shared" /></span>{/if}
    </div>
  </td>
  <td class="kind">{kindName(item)}</td>
  <td class="size">{item.type === 'file' ? formatSize(item.size) : `${store.count(item.id)} items`}</td>
  <td class="modified">
    <span>{relativeTime(item.updatedAt)}</span>
    <span class="by">·
      {#if store.isAgent(item.updatedBy)}<Icon icon={Bot} size="sm" />{/if}
      {store.actorName(item.updatedBy)}
    </span>
  </td>
  <td class="more">
    <Menu
      icon={Ellipsis}
      iconOnly
      variant="ghost"
      size="sm"
      align="end"
      aria-label="Actions for {item.name}"
      items={itemMenu(targets)}
      onAction={(v) => runItemAction(v, targets)}
    />
  </td>
</tr>

<style>
  tr {
    height: var(--control-md);
    cursor: default;
    -webkit-user-select: none;
    user-select: none;
  }
  td {
    padding: var(--space-1) var(--space-3) var(--space-1) var(--space-2);
    font: var(--type-ui);
    color: var(--color-fg-muted);
    white-space: nowrap;
    transition: background-color var(--duration-fast) var(--ease-standard);
  }
  td:first-child {
    border-start-start-radius: var(--radius-md);
    border-end-start-radius: var(--radius-md);
  }
  td:last-child {
    border-start-end-radius: var(--radius-md);
    border-end-end-radius: var(--radius-md);
  }
  tr:hover td {
    background: var(--color-surface-hover);
  }
  tr[data-selected] td {
    background: var(--color-accent-subtle);
  }
  tr[data-cursor] td:first-child {
    box-shadow: inset 2px 0 0 var(--color-accent); /* keyboard cursor marker */
  }
  tr[data-drop] td {
    background: var(--color-accent-subtle);
    outline: 1px solid var(--color-accent); /* hairline drop target */
    outline-offset: -1px;
  }
  .name {
    width: 100%;
    max-width: 0; /* the name column takes the slack and truncates */
    color: var(--color-fg);
  }
  .cell {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .icon {
    display: inline-flex;
    flex: none;
  }
  a {
    overflow: hidden;
    text-overflow: ellipsis;
    font: var(--type-label);
    color: inherit;
    text-decoration: none;
  }
  a:hover {
    text-decoration: underline;
  }
  .size {
    text-align: end;
    font: var(--type-code);
  }
  .by {
    display: inline-flex;
    gap: var(--space-1);
    align-items: center;
    color: var(--color-fg-subtle);
  }
  .more {
    width: var(--control-md);
    text-align: end;
  }
  .more :global([data-slot='menu-trigger']) {
    opacity: 0;
  }
  tr:hover .more :global([data-slot='menu-trigger']),
  tr[data-selected] .more :global([data-slot='menu-trigger']),
  .more :global([data-slot='menu-trigger']:focus-visible),
  .more :global([data-slot='menu-trigger'][data-open]) {
    opacity: 1;
  }
  .mark {
    display: inline-flex;
    flex: none;
    color: var(--color-fg-subtle);
  }
</style>
