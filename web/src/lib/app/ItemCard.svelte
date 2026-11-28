<!-- Compact tile for a file or folder: icon, name and meta side by side (no empty preview area). Needs a ListContext (see list-context.ts). -->
<script lang="ts">
  import Pin from '@lucide/svelte/icons/pin';
  import Link from '@lucide/svelte/icons/link';
  import { Icon } from '#lib/components/index.ts';
  import { store, type Item } from '#lib/mock/index.ts';
  import { dnd, dragEnd, dragLeave, dragOver, dragStart, drop } from './dnd.svelte.ts';
  import { formatSize, relativeTime } from './format.ts';
  import ItemIcon from './ItemIcon.svelte';
  import { getListContext } from './list-context.ts';
  import RenameInput from './RenameInput.svelte';

  let { item }: { item: Item } = $props();
  const ctx = getListContext();

  const selected = $derived(ctx.selection.has(item.id));
  const renaming = $derived(ctx.renamingId() === item.id);
  const folder = $derived(item.type === 'folder' ? item : null);
  const pinned = $derived(!!item.pinnedAt);
  const shared = $derived(store.sharesOf(item.id).length > 0);
  const meta = $derived(
    item.type === 'file' ? `${formatSize(item.size)} · ${relativeTime(item.updatedAt)}` : `${store.count(item.id)} items`,
  );
</script>

<!-- Keyboard access is handled by the listing (j/k, arrows, Enter) through shortcuts.ts. -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<li
  class="card"
  role="option"
  data-item={item.id}
  data-selected={selected ? '' : undefined}
  data-cursor={ctx.selection.cursor === item.id ? '' : undefined}
  data-drop={folder && dnd.over === item.id ? '' : undefined}
  draggable={ctx.draggable && !renaming}
  aria-selected={selected}
  onclick={(e) => ctx.selection.click(item.id, e, ctx.order())}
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
  <ItemIcon {item} size={32} />
  <div class="text">
    {#if renaming}
      <RenameInput value={item.name} oncommit={(n) => ctx.rename(item, n)} oncancel={ctx.cancelRename} />
    {:else}
      <a class="name" href={store.hrefOf(item)} draggable="false" tabindex="-1" onclick={(e) => e.detail > 0 && e.preventDefault()}>{item.name}</a>
    {/if}
    <span class="meta">{meta}</span>
  </div>
  {#if pinned || shared}
    <span class="marks">
      {#if shared}<span title="Shared with a link"><Icon icon={Link} size="sm" label="Shared" /></span>{/if}
      {#if pinned}<span title="Pinned"><Icon icon={Pin} size="sm" label="Pinned" /></span>{/if}
    </span>
  {/if}
</li>

<style>
  .card {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
    padding: var(--space-2) var(--space-3) var(--space-2) var(--space-2);
    list-style: none;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-sm);
    cursor: default;
    -webkit-user-select: none;
    user-select: none;
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      border-color var(--duration-fast) var(--ease-standard);
  }
  .card:hover {
    background: var(--color-surface-hover);
  }
  .card[data-selected],
  .card[data-drop] {
    background: var(--color-accent-subtle);
    border-color: var(--color-accent);
  }
  .card[data-cursor] {
    outline: 2px solid var(--color-focus); /* focus ring */
    outline-offset: 1px;
  }
  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    overflow: hidden;
    font: var(--type-label);
    color: var(--color-fg);
    text-overflow: ellipsis;
    text-decoration: none;
    white-space: nowrap;
  }
  .card[data-selected] .name {
    color: var(--color-accent-text);
  }
  .meta {
    overflow: hidden;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .marks {
    display: flex;
    gap: var(--space-1);
    align-self: flex-start;
    color: var(--color-fg-subtle);
  }
</style>
