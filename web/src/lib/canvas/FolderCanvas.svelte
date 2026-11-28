<!--
  A folder on the canvas: the graph, plus islands that appear only when they apply:
    br  the dock, a column in the corner: create, share, more; with a selection it turns into the selection's
        tools. Zoom and recentre sit beside it (after you pan or zoom)
    bl  README note (when the folder has one) and agent activity (an agent changed something today)
    tr  link status (when the folder is shared)
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import ArrowRightLeft from '@lucide/svelte/icons/arrow-right-left';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Bot from '@lucide/svelte/icons/bot';
  import Copy from '@lucide/svelte/icons/copy';
  import Download from '@lucide/svelte/icons/download';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import FilePlus from '@lucide/svelte/icons/file-plus';
  import FolderPlus from '@lucide/svelte/icons/folder-plus';
  import Link from '@lucide/svelte/icons/link';
  import LocateFixed from '@lucide/svelte/icons/locate-fixed';
  import Minus from '@lucide/svelte/icons/minus';
  import Pin from '@lucide/svelte/icons/pin';
  import PinOff from '@lucide/svelte/icons/pin-off';
  import Plus from '@lucide/svelte/icons/plus';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Upload from '@lucide/svelte/icons/upload';
  import X from '@lucide/svelte/icons/x';
  import type { MenuEntry } from '#lib/components/index.ts';
  import Markdown from '#lib/app/Markdown.svelte';
  import { download, itemMenu, runItemAction, setPinned, trashItems, uploadFiles } from '#lib/app/actions.ts';
  import { relativeTime } from '#lib/app/format.ts';
  import { registerActions } from '#lib/app/palette-actions.svelte.ts';
  import { defineShortcuts, type ShortcutDef } from '#lib/app/shortcuts.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { store, type Folder, type Id, type Item } from '#lib/mock/index.ts';
  import Graph from './Graph.svelte';
  import Island from './Island.svelte';
  import { newDocument, openItem } from './nav.ts';
  import Pod from './Pod.svelte';
  import Tool from './Tool.svelte';

  /** `active` is false while a sheet is open over the folder: its islands and keys step aside. */
  let { folder, active = true, open = null }: { folder: Folder; active?: boolean; open?: Id | null } = $props();

  let graph = $state<Graph>();
  let selected = $state<Id[]>([]);
  let cursor = $state<Id | null>(null);
  let camera = $state({ moved: false, scale: 1 });
  let readmeOpen = $state(false);

  const isRoot = $derived(folder.id === store.rootId);
  const picked = $derived(selected.map((id) => store.item(id)).filter((i): i is Item => !!i && !i.deletedAt));
  const shares = $derived(store.sharesOf(folder.id));
  const readme = $derived(store.children(folder.id).find((c) => c.type === 'file' && c.name.toLowerCase() === 'readme.md'));
  const readmeText = $derived(readme ? store.content(readme.id) : undefined);
  /** The latest change an agent made in this folder in the last day. */
  const agentChange = $derived.by(() => {
    const day = Date.now() - 864e5;
    return store
      .children(folder.id)
      .filter((c) => store.isAgent(c.updatedBy) && Date.parse(c.updatedAt) > day)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  });

  $effect(() => {
    if (active) ui.currentFolderId = folder.id;
  });
  $effect(() => {
    void folder.id;
    readmeOpen = false;
  });

  const newMenu: MenuEntry[] = [
    { value: 'folder', label: 'New folder', icon: FolderPlus, shortcut: 'n' },
    { value: 'doc', label: 'New document', icon: FilePlus },
    { value: 'upload', label: 'Upload files', icon: Upload, shortcut: 'u' },
  ];
  const onNew = (v: string) => (v === 'folder' ? ui.newFolder(folder.id) : v === 'doc' ? newDocument() : uploadFiles());

  const folderMenu = $derived<MenuEntry[]>(
    isRoot ? [{ value: 'copy-path', label: 'Copy path', icon: Copy }] : itemMenu([folder]).filter((e) => !('value' in e) || !['open', 'share', 'download'].includes(e.value)),
  );
  function onFolderMenu(v: string) {
    if (v === 'trash') {
      const parent = store.folder(folder.parentId);
      trashItems([folder]);
      if (parent) void goto(store.hrefOf(parent));
      return;
    }
    runItemAction(v, [folder]);
  }
  function onSelectionMenu(v: string) {
    if (v === 'open') return openItem(picked[0]);
    runItemAction(v, picked);
    if (v === 'trash') selected = [];
  }
  const allPinned = $derived(picked.length > 0 && picked.every((i) => i.pinnedAt));

  const on = (defs: ShortcutDef[]) => defs.map((d) => ({ ...d, when: () => active && (d.when?.() ?? true) }));
  onMount(() =>
    defineShortcuts(on([
      { keys: ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'shift+arrowup', 'shift+arrowdown'], display: ['←', '→', '↑', '↓'], description: 'Travel along the graph (← parent, → children)', group: 'Canvas', repeat: true, run: (e) => graph?.handleKey(e) },
      { keys: 'enter', description: 'Open the highlighted node', group: 'Canvas', run: (e) => graph?.handleKey(e) },
      { keys: 'space', description: 'Select the highlighted node', group: 'Canvas', run: (e) => graph?.handleKey(e) },
      { keys: 'f2', description: 'Rename', group: 'Canvas', run: (e) => graph?.handleKey(e) },
      { keys: 'escape', description: 'Clear the selection', group: 'Canvas', when: () => selected.length > 0, run: () => (selected = []) },
      { keys: ['backspace', 'alt+arrowup'], description: 'Go to the parent folder', group: 'Canvas', when: () => !isRoot, run: () => openItem(store.folder(folder.parentId)!) },
      { keys: 'mod+a', description: 'Select everything in this folder', group: 'Canvas', run: (e) => (e.preventDefault(), (selected = store.children(folder.id).map((c) => c.id))) },
      { keys: 'delete', description: 'Move the selection to trash', group: 'Canvas', when: () => picked.length > 0, run: () => (trashItems(picked), (selected = [])) },
      { keys: 'u', description: 'Upload files', group: 'Canvas', run: uploadFiles },
      { keys: '0', description: 'Recentre the view', group: 'Canvas', run: () => graph?.recenter() },
      { keys: ['=', 'shift+='], description: 'Zoom in', group: 'Canvas', run: () => graph?.zoomBy(1.2) },
      { keys: '-', description: 'Zoom out', group: 'Canvas', run: () => graph?.zoomBy(1 / 1.2) },
      { keys: 'r', description: 'Show or hide the README', group: 'Canvas', when: () => !!readmeText, run: () => (readmeOpen = !readmeOpen) },
    ])),
  );
  onMount(() =>
    registerActions(() => !active ? [] : [
      { id: 'canvas:share', label: 'Share this folder…', icon: Share2, run: () => ui.shareItem(folder), when: () => !isRoot },
      { id: 'canvas:readme', label: readmeOpen ? 'Hide README' : 'Read the README', icon: BookOpen, shortcut: 'r', run: () => (readmeOpen = !readmeOpen), when: () => !!readmeText },
      { id: 'canvas:recenter', label: 'Recentre the view', icon: LocateFixed, shortcut: '0', run: () => graph?.recenter() },
    ]),
  );
</script>

<Graph bind:this={graph} focus={folder} {open} bind:selected bind:cursor bind:camera onopen={openItem}>
  {#snippet ghost()}
    <div class="ghost-node">
      <Tool icon={Plus} label="New" hint="Folder, document or upload. Or drop files anywhere." side="right" menu={newMenu} onAction={onNew} menuAlign="start" />
    </div>
  {/snippet}
</Graph>

{#if active}
<!-- bottom right: the dock (a column), or the selection's tools -->
{#if picked.length}
  <Island at="br" id="selection" steady>
    <Pod tone="accent" orientation="vertical" label="Selection">
      <span class="count" aria-live="polite">{picked.length}</span>
      {#if picked.length === 1}
        <Tool icon={Share2} label="Share" hint="Create a link for {picked[0].name}" side="left" onclick={() => ui.shareItem(picked[0])} />
      {/if}
      <Tool icon={ArrowRightLeft} label="Move" hint="Move to another folder" side="left" onclick={() => ui.moveItems(picked)} />
      <Tool icon={allPinned ? PinOff : Pin} label={allPinned ? 'Unpin' : 'Pin'} hint="Pinned items come first" side="left" onclick={() => setPinned(picked, !allPinned)} />
      <Tool icon={Download} label="Download" side="left" onclick={() => download(picked)} />
      <Tool icon={Trash2} label="Move to trash" hint="Undo with {'⌘Z'}" shortcut="delete" tone="danger" side="left" onclick={() => (trashItems(picked), (selected = []))} />
      <Tool icon={Ellipsis} label="More" menu={itemMenu(picked)} onAction={onSelectionMenu} side="left" menuAlign="end" />
      <span class="sep"></span>
      <Tool icon={X} label="Clear selection" shortcut="escape" side="left" onclick={() => (selected = [])} />
    </Pod>
  </Island>
{:else}
  <Island at="br" id="dock">
    <Pod orientation="vertical" label="Folder">
      <Tool icon={FolderPlus} label="New folder" shortcut="n" side="left" onclick={() => ui.newFolder(folder.id)} />
      <Tool icon={FilePlus} label="New document" hint="An empty Markdown file, ready to edit" side="left" onclick={newDocument} />
      <Tool icon={Upload} label="Upload" hint="Add files from your computer" shortcut="u" side="left" onclick={uploadFiles} />
      {#if !isRoot}
        <span class="sep"></span>
        <Tool icon={Share2} label="Share folder" hint="A link to everything in {folder.name}" tone="accent" side="left" onclick={() => ui.shareItem(folder)} />
      {/if}
      <Tool icon={Ellipsis} label="Folder options" menu={folderMenu} onAction={onFolderMenu} side="left" menuAlign="end" />
    </Pod>
  </Island>
{/if}

<!-- bottom left: README note and agent activity -->
{#if readmeText && readmeOpen}
  <Island at="bl" id="readme" order={1}>
    <Pod shape="panel" label="README">
      <div class="note">
        <Markdown source={readmeText} />
      </div>
    </Pod>
  </Island>
{/if}
{#if readmeText || agentChange}
  <Island at="bl" id="notes">
    <Pod label="Notes">
      {#if readmeText}
        <Tool icon={BookOpen} label="README" hint={readmeOpen ? 'Hide the folder notes' : 'What this folder is for'} shortcut="r" pressed={readmeOpen} onclick={() => (readmeOpen = !readmeOpen)} />
      {/if}
      {#if agentChange}
        <Tool
          icon={Bot}
          label="{store.actorName(agentChange.updatedBy)} was here"
          hint="Changed {agentChange.name} {relativeTime(agentChange.updatedAt)}"
          badge
          onclick={() => openItem(agentChange)}
        />
      {/if}
    </Pod>
  </Island>
{/if}

<!-- bottom right, beside the dock: view controls, only once the view was moved -->
{#if camera.moved}
  <Island at="br" id="zoom" order={1}>
    <Pod label="View">
      <Tool icon={Minus} label="Zoom out" shortcut="-" onclick={() => graph?.zoomBy(1 / 1.2)} />
      <span class="zoom">{Math.round(camera.scale * 100)}%</span>
      <Tool icon={Plus} label="Zoom in" shortcut="=" onclick={() => graph?.zoomBy(1.2)} />
      <Tool icon={LocateFixed} label="Recentre" shortcut="0" onclick={() => graph?.recenter()} />
    </Pod>
  </Island>
{/if}

<!-- top right: link status -->
{#if shares.length}
  <Island at="tr" id="links" order={1}>
    <Pod label="Links">
      <Tool icon={Link} label="Shared with {shares.length === 1 ? 'a link' : `${shares.length} links`}" hint="Anyone with the link can {shares[0]?.permission}. Click to manage." side="left" badge={shares.length > 1 ? shares.length : undefined} onclick={() => ui.shareItem(folder)} />
    </Pod>
  </Island>
{/if}
{/if}

<style>
  .ghost-node {
    display: flex;
    align-items: center;
    height: var(--control-md);
  }
  .ghost-node :global(.tool) {
    border: 1.5px dashed var(--color-border-strong);
    border-radius: var(--radius-md); /* matches the graph nodes */
  }
  .note {
    width: min(var(--width-form), calc(100vw - var(--space-8)));
    max-height: min(50vh, 28rem);
    overflow: auto;
    padding: var(--space-4) var(--space-6);
  }
  .zoom {
    min-width: 4ch;
    font: var(--type-caption);
    font-variant-numeric: tabular-nums;
    text-align: center;
    color: var(--color-fg-muted);
  }
</style>
