<!--
  The folder page: breadcrumbs, header, toolbar, listing (grid or table), README.
  Selection, keyboard navigation, context menu, drag to move and inline rename live here.
  Pass the folder to show; the route resolves it.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import ArrowDownUp from '@lucide/svelte/icons/arrow-down-up';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import Link from '@lucide/svelte/icons/link';
  import ListIcon from '@lucide/svelte/icons/list';
  import Share2 from '@lucide/svelte/icons/share-2';
  import { usePreference } from '@ui-sdk/svelte/preferences';
  import { toast } from '@ui-sdk/svelte/toast';
  import { onMount, tick } from 'svelte';
  import { Badge, Breadcrumbs, Button, EmptyState, FileIcon, FolderIcon, Menu, type MenuEntry, SegmentedControl } from '#lib/components/index.ts';
  import { store, type Folder, type Item, type SortDir, type SortKey } from '#lib/mock/index.ts';
  import { viewPreference } from '#lib/preferences.ts';
  import { copyText, itemMenu, newDocument, open, runItemAction, trashItems, uploadFiles } from './actions.ts';
  import ContextMenu from './ContextMenu.svelte';
  import { formatSize, plural, relativeTime } from './format.ts';
  import FileTable from './FileTable.svelte';
  import ItemCard from './ItemCard.svelte';
  import { setListContext } from './list-context.ts';
  import Markdown from './Markdown.svelte';
  import { Selection } from './selection.svelte.ts';
  import { defineShortcuts } from './shortcuts.ts';
  import { registerActions } from './palette-actions.svelte.ts';
  import FolderPlus from '@lucide/svelte/icons/folder-plus';
  import Upload from '@lucide/svelte/icons/upload';
  import Terminal from '@lucide/svelte/icons/terminal';
  import { ui } from './ui.svelte.ts';
  import NewMenu from './NewMenu.svelte';
  import SelectionBar from './SelectionBar.svelte';

  let { folder }: { folder: Folder } = $props();

  const view = usePreference(viewPreference);
  const isGrid = $derived(view.current.value === 'grid');
  const isRoot = $derived(folder.id === store.rootId);

  // ---- data ----
  let sort = $state<{ key: SortKey; dir: SortDir }>({ key: 'name', dir: 'asc' });
  $effect(() => {
    sort = folder.sort ?? { key: 'name', dir: 'asc' };
    selection.clear();
  });
  const listing = $derived(store.list(folder.id, sort));
  // One continuous flow: pinned first, then folders, then files. No section headings.
  const items = $derived<Item[]>([...listing.pinned, ...(listing.folders as Item[]), ...(listing.files as Item[])]);
  const groups = $derived([{ items }]);
  const order = $derived(items.map((i) => i.id));
  const folderCount = $derived(items.filter((i) => i.type === 'folder').length);
  const total = $derived(order.length);
  const crumbs = $derived(
    store.ancestors(folder).map((f) => ({ label: f.id === store.rootId ? 'My files' : f.name, href: store.hrefOf(f) })),
  );
  const readme = $derived(store.children(folder.id).find((c) => c.type === 'file' && c.name === 'README.md'));
  const shares = $derived(store.sharesOf(folder.id));
  const shared = $derived(store.isShared(folder));

  // ---- selection ----
  const selection = new Selection();
  const selected = $derived(order.filter((id) => selection.has(id)).map((id) => store.item(id)!).filter(Boolean));

  setListContext({
    selection,
    order: () => order,
    selected: () => selected,
    renamingId: () => ui.renamingId,
    open,
    contextmenu: (e, item) => {
      const items = selection.has(item.id) ? selected : [item];
      ctxMenu.show(e, itemMenu(items), (v) => runItemAction(v, items));
    },
    rename: (item, name) => {
      ui.renamingId = null;
      const res = store.rename(item, name);
      if (!res.ok) toast.error(res.error);
    },
    cancelRename: () => (ui.renamingId = null),
    draggable: true,
  });

  let ctxMenu: ContextMenu;
  let listEl: HTMLElement | undefined = $state();

  const folderMenu: MenuEntry[] = [
    { value: 'folder', label: 'New folder' },
    { value: 'doc', label: 'New document' },
    { value: 'upload', label: 'Upload files' },
  ];
  function emptyContext(e: MouseEvent) {
    if ((e.target as HTMLElement).closest('[data-item]')) return;
    selection.clear();
    ctxMenu.show(e, folderMenu, (v) => {
      if (v === 'folder') ui.newFolder(folder.id);
      else if (v === 'doc') newDocument();
      else uploadFiles();
    });
  }

  // ---- keyboard ----
  function columns(): number {
    if (!isGrid || !listEl) return 1;
    const cards = [...listEl.querySelectorAll<HTMLElement>('li[data-item]')];
    if (!cards.length) return 1;
    return Math.max(1, cards.filter((c) => c.offsetTop === cards[0].offsetTop).length);
  }
  async function move(delta: number, extend = false) {
    if (!order.length) return;
    const cur = selection.cursor ? order.indexOf(selection.cursor) : -1;
    const next = cur < 0 ? (delta > 0 ? 0 : order.length - 1) : Math.min(order.length - 1, Math.max(0, cur + delta));
    selection.moveTo(order[next], order, extend);
    await tick();
    listEl?.querySelector(`[data-item="${order[next]}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  const idle = () => ui.renamingId === null;
  const single = () => (selected.length === 1 ? selected[0] : null);

  onMount(() =>
    registerActions(() => [
      { id: 'act:new-folder', label: `New folder in ${isRoot ? 'My files' : folder.name}`, icon: FolderPlus, shortcut: 'n', run: () => ui.newFolder(folder.id) },
      { id: 'act:upload', label: `Upload to ${isRoot ? 'My files' : folder.name}`, icon: Upload, run: uploadFiles },
      { id: 'folder:share', label: 'Share this folder…', icon: Share2, run: () => ui.shareItem(folder), when: () => !isRoot },
      { id: 'folder:pull', label: 'Copy folio pull -r command', icon: Terminal, run: () => void copyText(`folio pull -r ${store.pathOf(folder)}`, 'command') },
    ]),
  );

  onMount(() => {
    ui.currentFolderId = folder.id;
    const off = defineShortcuts([
      { keys: ['j', 'arrowdown'], display: ['↓', 'J'], description: 'Next item', group: 'Listing', repeat: true, when: idle, run: (e) => { e.preventDefault(); void move(isGrid && e.key === 'ArrowDown' ? columns() : 1, e.shiftKey); } },
      { keys: ['k', 'arrowup'], display: ['↑', 'K'], description: 'Previous item', group: 'Listing', repeat: true, when: idle, run: (e) => { e.preventDefault(); void move(isGrid && e.key === 'ArrowUp' ? -columns() : -1, e.shiftKey); } },
      { keys: 'arrowright', description: 'Next item (grid)', group: 'Listing', repeat: true, when: () => idle() && isGrid, run: (e) => { e.preventDefault(); void move(1, e.shiftKey); } },
      { keys: 'arrowleft', description: 'Previous item (grid)', group: 'Listing', repeat: true, when: () => idle() && isGrid, run: (e) => { e.preventDefault(); void move(-1, e.shiftKey); } },
      { keys: 'enter', description: 'Open', group: 'Listing', when: () => idle() && !!single(), run: () => open(single()!) },
      { keys: 'f2', description: 'Rename', group: 'Listing', when: () => idle() && !!single(), run: () => ui.rename(single()!) },
      { keys: 'delete', description: 'Move to trash (undo with Ctrl+Z)', group: 'Listing', when: () => idle() && selected.length > 0, run: () => { trashItems(selected); selection.clear(); } },
      { keys: 'mod+a', description: 'Select all', group: 'Listing', when: idle, run: (e) => { e.preventDefault(); selection.selectAll(order); } },
      { keys: 'escape', description: 'Clear selection', group: 'Listing', when: () => selection.count > 0, run: () => selection.clear() },
      { keys: ['backspace', 'alt+arrowup'], description: 'Go to parent folder', group: 'Navigation', when: () => idle() && !isRoot, run: () => goto(store.hrefOf(store.folder(folder.parentId)!)) },
    ]);
    return () => {
      off();
      if (ui.currentFolderId === folder.id) ui.currentFolderId = null;
    };
  });

  // ---- header actions ----
  const headerMenu = $derived(itemMenu([folder]).filter((e) => !('value' in e && ['open', 'share'].includes(e.value))));
  function sortBy(key: SortKey) {
    sort = sort.key === key ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'updated' ? 'desc' : 'asc' };
  }
  const sortLabels: Record<SortKey, string> = { name: 'Name', updated: 'Modified', kind: 'Kind', size: 'Size' };
  const sortItems: MenuEntry[] = Object.entries(sortLabels).map(([value, label]) => ({ value, label }));
  const pullCmd = $derived(`folio push ./file.md ${store.pathOf(folder) === '/' ? '/' : store.pathOf(folder) + '/'}`);
  const lastChange = $derived(
    store.children(folder.id).reduce<Item | null>((a, b) => (!a || b.updatedAt > a.updatedAt ? b : a), null),
  );
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="folder" oncontextmenu={emptyContext} onclick={(e) => { if (!(e.target as HTMLElement).closest('[data-item],button,a,[role=toolbar]')) selection.clear(); }}>
  <header class="head">
    <div class="where">
      <div class="title-row">
        {#if !isRoot}
          <nav class="path" aria-label="Breadcrumb">
            {#each crumbs.slice(0, -1) as c (c.href)}<a href={c.href}>{c.label}</a><span class="sep" aria-hidden="true">/</span>{/each}
          </nav>
        {/if}
        <FolderIcon size={24} color={folder.color} emoji={folder.icon} open filled={total > 0} />
        <h1>{isRoot ? 'My files' : folder.name}</h1>
        {#if shares.length}
          <Badge tone="accent" icon={Link}>{shares[0].permission}{shares.length > 1 ? ` +${shares.length - 1}` : ''}</Badge>
        {:else if shared}
          <Badge icon={Link}>via parent</Badge>
        {/if}
      </div>
      {#if folder.description}<p class="desc">{folder.description}</p>{/if}
    </div>
    <div class="actions" role="toolbar" aria-label="Folder actions">
      {#if total > 0}
        {#if isGrid}
          <Menu
            size="sm"
            variant="ghost"
            icon={ArrowDownUp}
            label={sortLabels[sort.key]}
            items={sortItems}
            onAction={(v) => sortBy(v as SortKey)}
          />
        {/if}
        <SegmentedControl
          size="sm"
          aria-label="View"
          value={view.current.value}
          onValueChange={(v) => v && viewPreference.set(v as 'grid' | 'list', { reason: 'press' })}
          options={[
            { value: 'grid', icon: LayoutGrid },
            { value: 'list', icon: ListIcon },
          ]}
        />
      {/if}
      {#if !isRoot}
        <Button icon={Share2} onclick={() => ui.shareItem(folder)}>Share</Button>
        <Menu
          icon={Ellipsis}
          iconOnly
          aria-label="More folder actions"
          align="end"
          items={headerMenu}
          onAction={(v) => runItemAction(v, [folder])}
        />
      {/if}
      <NewMenu />
    </div>
  </header>

  {#if total === 0}
    <EmptyState title="This folder is empty" description="Drop files here, upload them, or push from the terminal:">
      {#snippet illustration()}<FolderIcon size={48} color={folder.color} emoji={folder.icon} filled={false} />{/snippet}
      {#snippet actions()}
        <Button variant="primary" onclick={uploadFiles}>Upload files</Button>
        <Button onclick={() => ui.newFolder(folder.id)}>New folder</Button>
      {/snippet}
      <button type="button" class="cmd" onclick={() => copyText(pullCmd, 'command')} title="Copy command">
        <code>{pullCmd}</code>
      </button>
    </EmptyState>
  {:else}
    <div class="listing" bind:this={listEl}>
      {#if isGrid}
        <ul class="tiles" role="listbox" aria-label="Items in {folder.name || 'My files'}" aria-multiselectable="true">
          {#each items as item (item.id)}<ItemCard {item} />{/each}
        </ul>
      {:else}
        <FileTable {groups} {sort} onsort={sortBy} label="Items in {folder.name || 'My files'}" />
      {/if}
    </div>

    <p class="status">
      {plural(folderCount, 'folder')} · {plural(total - folderCount, 'file')}
      {#if lastChange}· updated {relativeTime(lastChange.updatedAt)} by {store.actorName(lastChange.updatedBy)}{/if}
    </p>

    {#if selected.length}
      <SelectionBar items={selected} onclear={() => selection.clear()} />
    {/if}
  {/if}

  {#if readme && readme.type === 'file' && store.content(readme.id)}
    <article class="readme">
      <header>
        <FileIcon kind="markdown" size={16} />
        <a href={store.hrefOf(readme)}>README.md</a>
      </header>
      <Markdown source={store.content(readme.id)!} />
    </article>
  {/if}

  <ContextMenu bind:this={ctxMenu} />
</div>

<style>
  .folder {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-height: 100%;
  }

  /* ---- header: one line (path + title + actions), description only if set ---- */
  .head {
    display: flex;
    align-items: flex-start;
    gap: var(--space-4);
  }
  .where {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }
  .title-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-md);
    min-width: 0;
  }
  .path {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    min-width: 0;
    font: var(--type-ui);
    white-space: nowrap;
  }
  .path a {
    overflow: hidden;
    color: var(--color-fg-muted);
    text-decoration: none;
    text-overflow: ellipsis;
  }
  .path a:hover {
    color: var(--color-fg);
  }
  .sep {
    color: var(--color-fg-subtle);
  }
  h1 {
    margin: 0;
    overflow: hidden;
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .desc {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  /* ---- listing ---- */
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-tile), 1fr));
    gap: var(--space-2);
    margin: 0;
    padding: 0;
  }
  .status {
    margin: 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }

  .cmd {
    padding: var(--space-2) var(--space-3);
    color: var(--color-fg);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    cursor: copy;
  }
  .cmd code {
    font: var(--type-code);
  }

  /* ---- README: plain content under a hairline, not a card ---- */
  .readme {
    margin-top: var(--space-6);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border);
  }
  .readme > header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-bottom: var(--space-3);
    font: var(--type-caption);
  }
  .readme > header a {
    color: var(--color-fg-subtle);
    text-decoration: none;
  }
  .readme > header a:hover {
    color: var(--color-fg);
  }
  .readme :global(.prose) {
    max-width: var(--width-reading);
  }
  @media (max-width: 900px) {
    .head {
      flex-wrap: wrap;
    }
    .path {
      display: none;
    }
  }
</style>
