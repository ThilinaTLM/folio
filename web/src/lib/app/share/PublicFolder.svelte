<!-- A shared folder: breadcrumbs inside the share, grid or list, limited to the shared subtree. -->
<script lang="ts">
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import List from '@lucide/svelte/icons/list';
  import { formatSize, relativeTime } from '#lib/app/format.ts';
  import { Breadcrumbs, EmptyState, SegmentedControl } from '#lib/components/index.ts';
  import FileIcon from '#lib/components/FileIcon.svelte';
  import FolderIcon from '#lib/components/FolderIcon.svelte';
  import { store, type Folder, type Item } from '#lib/mock/index.ts';

  let {
    root,
    folder,
    token,
    trail,
  }: {
    /** The shared folder. */
    root: Folder;
    /** The folder shown now (root or a descendant). */
    folder: Folder;
    token: string;
    /** Folders below `root` down to `folder`, for breadcrumbs. */
    trail: Folder[];
  } = $props();

  let view = $state<'grid' | 'list'>('grid');

  const listing = $derived(store.list(folder.id));
  const items = $derived<Item[]>([...listing.folders, ...listing.files]);
  const crumbs = $derived([
    { label: root.name, href: `/s/${token}` },
    ...trail.map((f, i) => ({ label: f.name, href: `/s/${token}/${trail.slice(0, i + 1).map((x) => encodeURIComponent(x.name)).join('/')}` })),
  ]);
  const base = $derived(`/s/${token}${trail.map((f) => '/' + encodeURIComponent(f.name)).join('')}`);
  const href = (item: Item) => `${base}/${encodeURIComponent(item.name)}`;
</script>

<div class="folder">
  <header>
    <Breadcrumbs items={crumbs} label="Location in this share" />
    <SegmentedControl
      size="sm"
      aria-label="View"
      value={view}
      onValueChange={(v) => v && (view = v as 'grid' | 'list')}
      options={[
        { value: 'grid', icon: LayoutGrid },
        { value: 'list', icon: List },
      ]}
    />
  </header>

  {#if folder.description && folder.id === root.id}
    <p class="desc">{folder.description}</p>
  {/if}

  {#if !items.length}
    <EmptyState title="This folder is empty" />
  {:else if view === 'grid'}
    <ul class="grid">
      {#each items as item (item.id)}
        <li>
          <a href={href(item)}>
            <span class="art">
              {#if item.type === 'folder'}
                <FolderIcon size={48} color={item.color} emoji={item.icon} filled={store.count(item.id) > 0} />
              {:else}
                <FileIcon size={48} kind={item.kind} name={item.name} />
              {/if}
            </span>
            <span class="name">{item.name}</span>
          </a>
        </li>
      {/each}
    </ul>
  {:else}
    <ul class="rows">
      {#each items as item (item.id)}
        <li>
          <a href={href(item)}>
            {#if item.type === 'folder'}
              <FolderIcon size={20} color={item.color} emoji={item.icon} filled={store.count(item.id) > 0} />
            {:else}
              <FileIcon size={20} kind={item.kind} name={item.name} />
            {/if}
            <span class="name">{item.name}</span>
            <span class="meta">{item.type === 'file' ? formatSize(item.size) : ''}</span>
            <span class="meta">{relativeTime(item.updatedAt)}</span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .folder {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }
  .desc {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-tile), 1fr));
    gap: var(--space-4);
  }
  .grid a {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-4);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
  }
  .grid a:hover,
  .rows a:hover {
    background: var(--color-surface-hover);
  }
  .art {
    display: grid;
    place-items: center;
    padding: var(--space-4);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-md);
    width: 100%;
  }
  .grid .name {
    max-width: 100%;
    overflow: hidden;
    font: var(--type-label);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .rows a {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-md);
    padding: var(--space-1) var(--space-2);
    font: var(--type-ui);
    border-radius: var(--radius-md);
  }
  .rows .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    min-width: 80px; /* layout: keeps meta columns aligned */
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    text-align: end;
  }
  a:focus-visible {
    outline: 2px solid var(--color-focus); /* focus ring */
    outline-offset: 2px;
  }
</style>
