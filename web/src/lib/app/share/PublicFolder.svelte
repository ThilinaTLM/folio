<!-- A shared folder: breadcrumbs and tools in the page's one bar (PublicBar), then a grid or list limited to the shared subtree. -->
<script lang="ts">
  import { Grid, List, Trash, FolderPlus, FilePlus, Upload } from '#lib/icons/index.ts';
  import { toast } from '@ui-sdk/svelte/toast';
  import { formatSize, relativeTime } from '#lib/app/format.ts';
  import { Breadcrumbs, Button, EmptyState, IconButton, TextField } from '#lib/components/index.ts';
  import { Confirm, Flyout, Tool, type ConfirmRequest } from '#lib/canvas/index.ts';
  import Tray from '#lib/app/viewers/Tray.svelte';
  import FileIcon from '#lib/components/FileIcon.svelte';
  import FolderIcon from '#lib/components/FolderIcon.svelte';
  import type { Folder, Item } from '#lib/store/index.ts';
  import type { PublicInfo, PublicModel } from '#lib/store/public.svelte.ts';
  import PublicBar from './PublicBar.svelte';
  import { shareCrumbs } from './share.ts';

  let {
    model,
    share,
    root,
    folder,
    token,
    trail,
  }: {
    model: PublicModel;
    share: PublicInfo;
    /** The shared folder. */
    root: Folder;
    /** The folder shown now (root or a descendant). */
    folder: Folder;
    token: string;
    /** Folders below `root` down to `folder`, for breadcrumbs. */
    trail: Folder[];
  } = $props();

  let view = $state<'grid' | 'list'>('grid');

  const listing = $derived(model.list(folder.id));
  const items = $derived<Item[]>([...listing.pinned, ...listing.folders, ...listing.files]);
  const crumbs = $derived(shareCrumbs(token, root, trail));
  const base = $derived(
    `/s/${token}${trail.map((f) => '/' + encodeURIComponent(f.name)).join('')}`,
  );
  const href = (item: Item) => `${base}/${encodeURIComponent(item.name)}`;

  // ---- edit links: create folders and files, upload, delete (deleted items go to the owner's trash) ----
  const editable = $derived(model.editable);
  let newFolderOpen = $state(false);
  let folderName = $state('');
  let folderError = $state('');
  let newFolderAnchor = $state<Element | undefined>();
  let ask = $state<ConfirmRequest | null>(null);

  function createFolder(e: SubmitEvent) {
    e.preventDefault();
    const r = model.createFolder(folder.id, folderName);
    if (!r.ok) {
      folderError = r.error;
      return;
    }
    newFolderOpen = false;
    folderName = '';
    folderError = '';
  }
  function newDocument() {
    const r = model.createFromTemplate(folder.id, model.uniqueName(folder.id, 'untitled.md'));
    if (!r.ok) toast.error(r.error);
  }
  function upload() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = () => {
      for (const f of input.files ?? []) {
        const r = model.upload(folder.id, f);
        if (!r.ok) toast.error(`Could not upload “${f.name}”`, { description: r.error });
      }
    };
    input.click();
  }
  function askRemove(item: Item, anchor: Element) {
    ask = {
      anchor,
      side: 'bottom',
      align: 'end',
      message: `Delete “${item.name}”? It moves to the owner's trash, where they can restore it.`,
      confirmLabel: 'Delete',
      run: () => {
        const r = model.remove(item);
        if (!r.ok) toast.error(r.error);
      },
    };
  }
</script>

<PublicBar {share} few={!editable}>
  {#snippet title()}
    <span class="crumbs"><Breadcrumbs items={crumbs} label="Location in this share" /></span>
  {/snippet}
  {#snippet tools()}
    {#if editable}
      <Tool
        icon={FolderPlus}
        label="New folder"
        side="bottom"
        onclick={(e) => (
          (folderName = ''),
          (folderError = ''),
          (newFolderAnchor = e.currentTarget as Element),
          (newFolderOpen = true)
        )}
      />
      <Tool
        icon={FilePlus}
        label="New document"
        hint="An empty Markdown file"
        side="bottom"
        onclick={newDocument}
      />
      <Tool
        icon={Upload}
        label="Upload"
        hint="Add files to this folder"
        side="bottom"
        onclick={upload}
      />
      <span class="sep" aria-hidden="true"></span>
    {/if}
    <Tray label="View">
      <Tool
        icon={Grid}
        label="Grid"
        side="bottom"
        pressed={view === 'grid'}
        onclick={() => (view = 'grid')}
      />
      <Tool
        icon={List}
        label="List"
        side="bottom"
        pressed={view === 'list'}
        onclick={() => (view = 'list')}
      />
    </Tray>
  {/snippet}
</PublicBar>

<main class="folder">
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
                <FolderIcon
                  size={48}
                  color={item.color}
                  emoji={item.icon}
                  filled={model.count(item.id) > 0}
                />
              {:else}
                <FileIcon size={48} kind={item.kind} name={item.name} />
              {/if}
            </span>
            <span class="name">{item.name}</span>
          </a>
          {#if editable}<span class="del"
              ><IconButton
                size="sm"
                icon={Trash}
                label="Delete {item.name}"
                onclick={(e) => askRemove(item, e.currentTarget as Element)}
              /></span
            >{/if}
        </li>
      {/each}
    </ul>
  {:else}
    <ul class="rows">
      {#each items as item (item.id)}
        <li>
          <a href={href(item)}>
            {#if item.type === 'folder'}
              <FolderIcon
                size={20}
                color={item.color}
                emoji={item.icon}
                filled={model.count(item.id) > 0}
              />
            {:else}
              <FileIcon size={20} kind={item.kind} name={item.name} />
            {/if}
            <span class="name">{item.name}</span>
            <span class="meta">{item.type === 'file' ? formatSize(item.size) : ''}</span>
            <span class="meta">{relativeTime(item.updatedAt)}</span>
          </a>
          {#if editable}<IconButton
              size="sm"
              icon={Trash}
              label="Delete {item.name}"
              onclick={(e) => askRemove(item, e.currentTarget as Element)}
            />{/if}
        </li>
      {/each}
    </ul>
  {/if}
</main>

<Flyout bind:open={newFolderOpen} anchor={newFolderAnchor} title="New folder">
  <form class="new" onsubmit={createFolder}>
    <TextField
      size="sm"
      aria-label="Folder name"
      placeholder="Folder name"
      bind:value={folderName}
      error={folderError}
      autocomplete="off"
    />
    <div class="new-actions">
      <Button type="submit" size="sm" disabled={!folderName.trim()}>Create</Button>
    </div>
  </form>
</Flyout>
<Confirm bind:request={ask} />

<style>
  .new {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .new-actions {
    display: flex;
    justify-content: flex-end;
  }
  .rows li {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }
  .rows li a {
    flex: 1;
    min-width: 0;
  }
  .grid li {
    position: relative;
  }
  .grid .del {
    position: absolute;
    inset-block-start: var(--space-2);
    inset-inline-end: var(--space-2);
  }
  .folder {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-4) var(--space-6) var(--space-6);
  }
  @media (max-width: 900px) {
    .folder {
      padding: var(--space-4);
    }
  }
  .crumbs {
    min-width: 0;
    padding-inline-end: var(--space-1);
    overflow: hidden;
  }
  .crumbs :global(ol) {
    flex-wrap: nowrap;
    margin: 0;
    white-space: nowrap;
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
    border-radius: var(--radius);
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
    border-radius: var(--radius);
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
    border-radius: var(--radius);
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
