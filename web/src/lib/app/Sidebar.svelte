<!-- App sidebar: Places, Pinned, folder tree, storage meter. Used inline (wide) and in a Drawer (narrow). -->
<script lang="ts">
  import { page } from '$app/state';
  import Clock from '@lucide/svelte/icons/clock';
  import House from '@lucide/svelte/icons/house';
  import Link from '@lucide/svelte/icons/link';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Icon, List, ListItem, Progress, SectionLabel } from '#lib/components/index.ts';
  import { store } from '#lib/mock/index.ts';
  import { formatSize } from './format.ts';
  import FolderNav from './FolderNav.svelte';
  import ItemIcon from './ItemIcon.svelte';
  import { ui } from './ui.svelte.ts';

  const path = $derived(page.url.pathname);
  const used = $derived(store.usedBytes());
  const currentPath = $derived(decodeURIComponent(path).replace(/^\/files/, '') || '/');
  const currentItem = $derived(path.startsWith('/files') ? store.resolve(currentPath) : null);
  const currentFolder = $derived(currentItem ? (currentItem.type === 'folder' ? currentItem : store.folder(currentItem.folderId)) : null);
  const trashCount = $derived(store.trashEntries().length);
  const sharedCount = $derived(store.sharesOf().length);
</script>

<nav class="sidebar" aria-label="Sidebar">
  <List aria-label="Places">
    <ListItem href="/files" selected={path.startsWith('/files') && currentItem?.id === store.rootId}>
      {#snippet leading()}<Icon icon={House} size="sm" />{/snippet}
      My files
    </ListItem>
    <ListItem href="/recent" selected={path === '/recent'}>
      {#snippet leading()}<Icon icon={Clock} size="sm" />{/snippet}
      Recent
    </ListItem>
    <ListItem href="/shared" selected={path === '/shared'} meta={sharedCount ? String(sharedCount) : undefined}>
      {#snippet leading()}<Icon icon={Link} size="sm" />{/snippet}
      Shared with links
    </ListItem>
    <ListItem href="/trash" selected={path === '/trash'} meta={trashCount ? String(trashCount) : undefined}>
      {#snippet leading()}<Icon icon={Trash2} size="sm" />{/snippet}
      Trash
    </ListItem>
  </List>

  {#if store.pinned().length}
    <SectionLabel>Pinned</SectionLabel>
    <List aria-label="Pinned">
      {#each store.pinned() as item (item.id)}
        <ListItem href={store.hrefOf(item)} selected={currentItem?.id === item.id}>
          {#snippet leading()}<ItemIcon {item} size={16} />{/snippet}
          {item.name}
        </ListItem>
      {/each}
    </List>
  {/if}

  <SectionLabel>Folders</SectionLabel>
  <FolderNav current={currentFolder?.id ?? null} />

  <div class="storage">
    <Progress value={Math.min(100, (used / store.quota) * 100)} size="sm" aria-label="Storage used" />
    <span>{formatSize(used)} of {formatSize(store.quota)} used</span>
  </div>
</nav>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-height: 100%;
  }
  .sidebar :global([data-slot='section-label']) {
    margin: var(--space-4) 0 var(--space-1);
  }
  .storage {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-top: auto;
    padding: var(--space-4) var(--space-2) 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
</style>
