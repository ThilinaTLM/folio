<!--
  The app shell: top bar, sidebar (a Drawer under 900px), main area, and the global overlays
  (command palette, shortcuts, new folder, move, share). Wrap every signed-in route in it
  (done once, in routes/(app)/+layout.svelte). Screens can:
    - set `ui.currentFolderId` so New / Upload act on their folder
    - register shortcuts with `defineShortcut` (shortcuts.ts)
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount, type Snippet } from 'svelte';
  import { Preferences } from '@ui-sdk/svelte/preferences';
  import { Drawer } from '#lib/components/index.ts';
  import { viewPreference } from '#lib/preferences.ts';
  import { undoTrash } from './actions.ts';
  import CommandPalette from './CommandPalette.svelte';
  import MoveDialog from './MoveDialog.svelte';
  import NewFolderDialog from './NewFolderDialog.svelte';
  import ShareDialog from './ShareDialog.svelte';
  import ShortcutsDialog from './ShortcutsDialog.svelte';
  import Sidebar from './Sidebar.svelte';
  import { defineShortcuts } from './shortcuts.ts';
  import TopBar from './TopBar.svelte';
  import { ui } from './ui.svelte.ts';

  let { children }: { children: Snippet } = $props();

  onMount(() =>
    defineShortcuts([
      { keys: 'mod+k', description: 'Open the command palette', group: 'General', run: () => (ui.palette = !ui.palette), allowInInput: true },
      { keys: '/', description: 'Search', group: 'General', run: () => (ui.palette = true) },
      { keys: 'shift+/', description: 'Show keyboard shortcuts', group: 'General', run: () => (ui.shortcuts = true), display: ['?'] },
      { keys: 'n', description: 'New folder', group: 'General', run: () => ui.newFolder() },
      { keys: 'mod+z', description: 'Undo the last trash', group: 'General', run: () => undoTrash() },
      { keys: 'g f', description: 'Go to My files', group: 'Navigation', run: () => goto('/files') },
      { keys: 'g r', description: 'Go to Recent', group: 'Navigation', run: () => goto('/recent') },
      { keys: 'g s', description: 'Go to Shared with links', group: 'Navigation', run: () => goto('/shared') },
      { keys: 'g t', description: 'Go to Trash', group: 'Navigation', run: () => goto('/trash') },
    ]),
  );

  // Close the mobile drawer after navigating.
  $effect(() => {
    void page.url.pathname;
    ui.nav = false;
  });
</script>

<Preferences preferences={[viewPreference]}>
  <div class="shell">
    <TopBar />
    <div class="body">
      <aside class="side"><Sidebar /></aside>
      <main class="main" id="main">{@render children()}</main>
    </div>
    <Drawer bind:open={ui.nav} side="start" title="Navigation"><Sidebar /></Drawer>
    <CommandPalette />
    <ShortcutsDialog />
    <NewFolderDialog />
    <MoveDialog />
    <ShareDialog />
  </div>
</Preferences>

<style>
  .shell {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    height: 100dvh;
  }
  .body {
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
    min-height: 0;
  }
  .side {
    padding: var(--space-3) var(--space-2);
    overflow: auto;
    background: var(--color-bg-subtle);
    border-inline-end: 1px solid var(--color-border);
  }
  .main {
    min-width: 0;
    padding: var(--space-6) var(--space-8) var(--space-12);
    overflow: auto;
  }
  @media (max-width: 900px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }
    .side {
      display: none;
    }
    .main {
      padding-inline: var(--space-4);
    }
  }
</style>
