<!-- "Move to…" / "Copy to…": pick a destination folder from a searchable list. -->
<script lang="ts">
  import { Button, Dialog, FolderIcon, SearchInput } from '#lib/components/index.ts';
  import { fuzzyScore, store, type Folder } from '#lib/store/index.ts';
  import { moveInto } from './actions.ts';
  import { ui } from './ui.svelte.ts';

  let query = $state('');
  let target = $state<string | null>(null);

  $effect(() => {
    if (ui.moveOpen) {
      query = '';
      target = null;
    }
  });

  /** Folders the items can go into: not themselves, not inside themselves. */
  const options = $derived.by(() => {
    const moving = ui.moveTargets.filter((i) => i.type === 'folder').map((i) => i.id);
    const all: { folder: Folder; path: string; depth: number }[] = [
      { folder: store.root, path: '/', depth: 0 },
    ];
    for (const { item, path } of store.all()) {
      if (item.type !== 'folder') continue;
      if (
        !ui.moveCopy &&
        (moving.includes(item.id) ||
          moving.some((id) => path.startsWith(store.pathOf(store.folder(id)!) + '/')))
      )
        continue;
      all.push({ folder: item, path, depth: path.split('/').length - 1 });
    }
    const q = query.trim();
    const filtered = q ? all.filter((o) => fuzzyScore(q, o.path) > 0) : all;
    return filtered.sort((a, b) => a.path.localeCompare(b.path));
  });

  function confirm() {
    if (target && moveInto(ui.moveTargets, target, ui.moveCopy)) ui.moveOpen = false;
  }
</script>

<Dialog
  bind:open={ui.moveOpen}
  title={ui.moveCopy ? 'Copy to…' : 'Move to…'}
  description={ui.moveTargets.length === 1
    ? ui.moveTargets[0]?.name
    : `${ui.moveTargets.length} items`}
>
  <SearchInput bind:value={query} placeholder="Search folders" label="Search folders" />
  <ul class="folders" role="listbox" aria-label="Destination">
    {#each options as o (o.folder.id)}
      <li role="option" aria-selected={target === o.folder.id}>
        <button
          type="button"
          style:padding-inline-start="calc(var(--space-2) + {query ? 0 : o.depth} * var(--space-4))"
          onclick={() => (target = o.folder.id)}
          ondblclick={() => {
            target = o.folder.id;
            confirm();
          }}
        >
          <FolderIcon size={16} color={o.folder.color} emoji={o.folder.icon} />
          <span>{o.folder.id === store.rootId ? 'My files' : query ? o.path : o.folder.name}</span>
        </button>
      </li>
    {:else}
      <li class="none">No folders match.</li>
    {/each}
  </ul>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (ui.moveOpen = false)}>Cancel</Button>
    <Button variant="primary" disabled={!target} onclick={confirm}
      >{ui.moveCopy ? 'Copy here' : 'Move here'}</Button
    >
  {/snippet}
</Dialog>

<style>
  .folders {
    height: calc(var(--control-md) * 7);
    margin: var(--space-3) 0 0;
    padding: var(--space-1);
    overflow: auto;
    list-style: none;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  button {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    height: var(--control-md);
    padding-inline-end: var(--space-2);
    font: var(--type-ui);
    color: var(--color-fg);
    text-align: start;
    background: none;
    border: 0;
    border-radius: var(--radius-sm); /* nested: 8 − 4 (padding) */
    cursor: pointer;
  }
  button:hover {
    background: var(--color-surface-hover);
  }
  [aria-selected='true'] button {
    background: var(--color-accent-subtle);
    color: var(--color-accent-text);
  }
  .none {
    padding: var(--space-3);
    font: var(--type-ui);
    color: var(--color-fg-subtle);
  }
</style>
