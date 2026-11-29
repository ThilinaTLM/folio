<!--
  A folder on the canvas: the graph, plus islands that appear only when they apply:
    br  the dock, a column in the corner: create; with a selection it turns into the selection's tools.
        Zoom and recentre sit beside it (after you pan or zoom)
  Everything else about an item (share, rename, move, pin, color, trash) is in its context menu: right click a
  node, or the background for this folder's own menu.
    bl  README toggle and note (when the folder has one)
    tr  link status (when the folder is shared)
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import {
    ArrowUp,
    BookOpen,
    Close,
    Copy,
    Download,
    ExternalLink,
    FilePlus,
    FolderPlus,
    Link,
    Minus,
    Move,
    Pin,
    PinOff,
    Plus,
    Recenter,
    Share,
    Trash,
    Upload,
  } from '#lib/icons/index.ts';
  import { FolderIcon, type MenuEntry } from '#lib/components/index.ts';
  import ContextMenu from '#lib/app/ContextMenu.svelte';
  import Markdown from '#lib/app/Markdown.svelte';
  import {
    download,
    itemMenu,
    runItemAction,
    setPinned,
    trashItems,
    uploadFiles,
    newMenu,
  } from '#lib/app/actions.ts';
  import { createFolderIn } from '#lib/app/new-folder.ts';
  import { registerActions } from '#lib/app/palette-actions.svelte.ts';
  import { defineShortcuts, type ShortcutDef } from '#lib/app/shortcuts.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { store, type Folder, type Id, type Item } from '#lib/store/index.ts';
  import { useText } from '#lib/store/content.svelte.ts';
  import { wm } from './wm.svelte.ts';
  import Graph from './Graph.svelte';
  import { NODE_H, NODE_W } from './graph.ts';
  import Island from './Island.svelte';
  import InlineName from './InlineName.svelte';
  import { newDocument, openItem } from './nav.ts';
  import Pod from './Pod.svelte';
  import Tool from './Tool.svelte';

  /** `active` is false while a sheet is open over the folder: its islands and keys step aside. */
  let {
    folder,
    active = true,
    open = null,
  }: { folder: Folder; active?: boolean; open?: Id | null } = $props();

  let graph = $state<Graph>();
  let ctx = $state<ContextMenu>();
  let selected = $state<Id[]>([]);
  let cursor = $state<Id | null>(null);
  let camera = $state({ moved: false, scale: 1 });
  let readmeOpen = $state(false);

  /** The new-folder name is being typed on the ghost node. */
  const creating = $derived(ui.newFolderOpen && (ui.newFolderParent ?? folder.id) === folder.id);
  // Travelling away abandons it.
  $effect(() => {
    void folder.id;
    ui.newFolderOpen = false;
  });

  const isRoot = $derived(folder.id === store.rootId);
  const picked = $derived(selected.map((id) => store.item(id)).filter((i): i is Item => !!i));
  const shares = $derived(store.sharesOf(folder.id));
  const readme = $derived(
    store
      .children(folder.id)
      .find((c) => c.type === 'file' && c.name.toLowerCase() === 'readme.md'),
  );
  const readmeContent = useText(() => (readme?.type === 'file' ? readme : undefined));
  const readmeText = $derived(readmeContent.text);

  $effect(() => {
    if (active) ui.currentFolderId = folder.id;
  });
  $effect(() => {
    void folder.id;
    readmeOpen = false;
  });

  const onNew = (v: string) =>
    v === 'folder' ? ui.newFolder(folder.id) : v === 'doc' ? newDocument() : uploadFiles();

  /** The folder's own menu (background and focus node): create, then what you can do to the folder itself. */
  const folderMenu = $derived<MenuEntry[]>([
    ...newMenu,
    { type: 'separator' },
    ...(isRoot
      ? [{ value: 'copy-path', label: 'Copy path', icon: Copy } as MenuEntry]
      : itemMenu([folder]).filter((e) => !('value' in e) || e.value !== 'open')),
  ]);
  function onFolderMenu(v: string) {
    if (v === 'folder' || v === 'doc' || v === 'upload') return onNew(v);
    if (v === 'trash') {
      const parent = store.folder(folder.parentId);
      trashItems([folder]);
      if (parent) void goto(store.hrefOf(parent));
      return;
    }
    runItemAction(v, [folder]);
  }
  /** Right click: the background or the focus is this folder; a selected node stands for the whole selection. */
  function onMenu(e: MouseEvent, item: Item | null) {
    if (!item || item.id === folder.id) return ctx?.show(e, folderMenu, onFolderMenu);
    if (item.id === store.rootId) {
      return ctx?.show(
        e,
        [
          { value: 'open', label: 'Open', icon: ExternalLink },
          { value: 'copy-path', label: 'Copy path', icon: Copy },
        ],
        (v) => (v === 'open' ? openItem(item) : runItemAction(v, [item])),
      );
    }
    const targets = picked.length > 1 && picked.some((p) => p.id === item.id) ? picked : [item];
    // Ancestors hold the folder you're in: trashing one from here would pull the floor away.
    const isAncestor = store.ancestors(folder).some((a) => a.id === item.id);
    const entries = itemMenu(targets).filter(
      (en) => !isAncestor || !('value' in en) || en.value !== 'trash',
    );
    ctx?.show(e, entries, (v) => {
      if (v === 'open') return openItem(targets[0]);
      runItemAction(v, targets);
      if (v === 'trash') selected = selected.filter((id) => !targets.some((t) => t.id === id));
    });
  }
  const allPinned = $derived(picked.length > 0 && picked.every((i) => i.pinnedAt));

  const on = (defs: ShortcutDef[]) =>
    defs.map((d) => ({ ...d, when: () => active && (d.when?.() ?? true) }));
  onMount(() =>
    defineShortcuts(
      on([
        {
          keys: [
            'arrowleft',
            'arrowright',
            'arrowup',
            'arrowdown',
            'shift+arrowup',
            'shift+arrowdown',
          ],
          display: ['←', '→', '↑', '↓'],
          description: 'Travel along the graph (← parent, → children)',
          group: 'Canvas',
          repeat: true,
          run: (e) => graph?.handleKey(e),
        },
        {
          keys: 'enter',
          description: 'Open the highlighted node',
          group: 'Canvas',
          run: (e) => graph?.handleKey(e),
        },
        {
          keys: 'space',
          description: 'Select the highlighted node',
          group: 'Canvas',
          run: (e) => graph?.handleKey(e),
        },
        {
          keys: 'f2',
          description: 'Rename',
          group: 'Canvas',
          // a focused window renames its own title
          when: () => !wm.focused,
          run: (e) => graph?.handleKey(e),
        },
        {
          keys: 'escape',
          description: 'Clear the selection',
          group: 'Canvas',
          when: () => selected.length > 0,
          run: () => (selected = []),
        },
        {
          keys: ['backspace', 'alt+arrowup'],
          description: 'Go to the parent folder',
          group: 'Canvas',
          when: () => !isRoot,
          run: () => openItem(store.folder(folder.parentId)!),
        },
        {
          keys: 'mod+a',
          description: 'Select everything in this folder',
          group: 'Canvas',
          run: (e) => (e.preventDefault(), (selected = store.children(folder.id).map((c) => c.id))),
        },
        {
          keys: 'delete',
          description: 'Move the selection to trash',
          group: 'Canvas',
          when: () => picked.length > 0,
          run: () => (trashItems(picked), (selected = [])),
        },
        { keys: 'u', description: 'Upload files', group: 'Canvas', run: uploadFiles },
        {
          keys: '0',
          description: 'Recentre the view',
          group: 'Canvas',
          run: () => graph?.recenter(),
        },
        {
          keys: ['=', 'shift+='],
          description: 'Zoom in',
          group: 'Canvas',
          run: () => graph?.zoomBy(1.2),
        },
        { keys: '-', description: 'Zoom out', group: 'Canvas', run: () => graph?.zoomBy(1 / 1.2) },
        {
          keys: 'r',
          description: 'Show or hide the README',
          group: 'Canvas',
          when: () => !!readmeText,
          run: () => (readmeOpen = !readmeOpen),
        },
      ]),
    ),
  );
  onMount(() =>
    registerActions(() =>
      !active
        ? []
        : [
            {
              id: 'canvas:share',
              label: 'Share this folder',
              icon: Share,
              run: () => ui.shareItem(folder),
              when: () => !isRoot,
            },
            {
              id: 'canvas:readme',
              label: readmeOpen ? 'Hide README' : 'Read the README',
              icon: BookOpen,
              shortcut: 'r',
              run: () => (readmeOpen = !readmeOpen),
              when: () => !!readmeText,
            },
            {
              id: 'canvas:recenter',
              label: 'Recentre the view',
              icon: Recenter,
              shortcut: '0',
              run: () => graph?.recenter(),
            },
          ],
    ),
  );
</script>

<Graph
  bind:this={graph}
  focus={folder}
  {open}
  bind:selected
  bind:cursor
  bind:camera
  onopen={openItem}
  onmenu={active ? onMenu : undefined}
>
  {#snippet ghost()}
    {#if creating}
      <div class="naming" style:width="{NODE_W}px" style:height="{NODE_H}px">
        <FolderIcon size={20} />
        <InlineName
          label="Folder name"
          placeholder="Folder name"
          onsubmit={(name) => {
            const err = createFolderIn(folder.id, name);
            if (!err) ui.newFolderOpen = false;
            return err;
          }}
          oncancel={() => (ui.newFolderOpen = false)}
        />
      </div>
    {:else}
      <div class="ghost-node">
        <Tool
          icon={Plus}
          label="New"
          hint="Folder, document or upload. Or drop files anywhere."
          side="right"
          menu={newMenu}
          onAction={onNew}
          menuAlign="start"
        />
      </div>
    {/if}
  {/snippet}
</Graph>

{#if active}
  <!-- bottom left, in the corner: the dock (a column), or the selection's tools -->
  {#if picked.length}
    <Island at="bl" id="selection" steady>
      <Pod tone="accent" orientation="vertical" label="Selection">
        <span class="count" aria-live="polite">{picked.length}</span>
        <Tool
          icon={Move}
          label="Move"
          hint="Move to another folder"
          side="right"
          onclick={() => ui.moveItems(picked)}
        />
        <Tool
          icon={allPinned ? PinOff : Pin}
          label={allPinned ? 'Unpin' : 'Pin'}
          hint="Pinned items come first"
          side="right"
          onclick={() => setPinned(picked, !allPinned)}
        />
        <Tool icon={Download} label="Download" side="right" onclick={() => download(picked)} />
        <Tool
          icon={Trash}
          label="Move to trash"
          hint="Undo with {'⌘Z'}"
          shortcut="delete"
          tone="danger"
          side="right"
          onclick={() => (trashItems(picked), (selected = []))}
        />
        <span class="sep"></span>
        <Tool
          icon={Close}
          label="Clear selection"
          shortcut="escape"
          side="right"
          onclick={() => (selected = [])}
        />
      </Pod>
    </Island>
  {:else}
    <Island at="bl" id="dock">
      <Pod orientation="vertical" label="Folder">
        {#if !isRoot}
          <Tool
            icon={ArrowUp}
            label="Parent folder"
            hint={store.folder(folder.parentId)?.name || 'My files'}
            shortcut="backspace"
            side="right"
            onclick={() => openItem(store.folder(folder.parentId)!)}
          />
          <span class="sep"></span>
        {/if}
        <Tool
          icon={FolderPlus}
          label="New folder"
          shortcut="n"
          side="right"
          onclick={() => ui.newFolder(folder.id)}
        />
        <Tool
          icon={FilePlus}
          label="New document"
          hint="An empty Markdown file, ready to edit"
          side="right"
          onclick={newDocument}
        />
        <Tool
          icon={Upload}
          label="Upload"
          hint="Add files from your computer. Right click anything for more."
          shortcut="u"
          side="right"
          onclick={uploadFiles}
        />
      </Pod>
    </Island>
  {/if}

  <!-- bottom left, beside the dock: the README toggle and note -->
  {#if readmeText && readmeOpen}
    <Island at="bl" id="readme" order={2}>
      <Pod shape="panel" label="README">
        <div class="note">
          <Markdown source={readmeText} />
        </div>
      </Pod>
    </Island>
  {/if}
  {#if readmeText}
    <Island at="bl" id="notes" order={1}>
      <Pod label="Notes">
        <Tool
          icon={BookOpen}
          label="README"
          hint={readmeOpen ? 'Hide the folder notes' : 'What this folder is for'}
          shortcut="r"
          pressed={readmeOpen}
          onclick={() => (readmeOpen = !readmeOpen)}
        />
      </Pod>
    </Island>
  {/if}

  <!-- bottom right, in the corner: view controls, only once the view was moved -->
  {#if camera.moved}
    <Island at="br" id="zoom" order={1}>
      <Pod label="View">
        <Tool icon={Minus} label="Zoom out" shortcut="-" onclick={() => graph?.zoomBy(1 / 1.2)} />
        <span class="zoom">{Math.round(camera.scale * 100)}%</span>
        <Tool icon={Plus} label="Zoom in" shortcut="=" onclick={() => graph?.zoomBy(1.2)} />
        <Tool icon={Recenter} label="Recentre" shortcut="0" onclick={() => graph?.recenter()} />
      </Pod>
    </Island>
  {/if}

  <!-- top right: link status -->
  {#if shares.length}
    <Island at="tr" id="links" order={1}>
      <Pod label="Links">
        <Tool
          icon={Link}
          label="Shared with {shares.length === 1 ? 'a link' : `${shares.length} links`}"
          hint="Anyone with the link can {shares[0]?.permission}. Click to manage."
          side="left"
          badge={shares.length > 1 ? shares.length : undefined}
          onclick={() => ui.shareItem(folder)}
        />
      </Pod>
    </Island>
  {/if}
{/if}

<ContextMenu bind:this={ctx} />

<style>
  .ghost-node {
    display: flex;
    align-items: center;
    height: var(--control-md);
  }
  /* The naming node: same metrics as a graph node (Graph.svelte .main), solid focus border instead of dashes. */
  .naming {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: 0 var(--space-3) 0 var(--space-2);
    font: var(--type-ui);
    color: var(--color-fg);
    background: var(--color-surface);
    border: 1px solid var(--color-fg-muted);
    border-radius: var(--radius);
    cursor: text;
  }
  .naming:has(:global([data-invalid])) {
    border-color: var(--color-danger);
  }
  .ghost-node :global(.tool) {
    border: 1.5px dashed var(--color-border-strong);
    border-radius: var(--radius); /* matches the graph nodes */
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
