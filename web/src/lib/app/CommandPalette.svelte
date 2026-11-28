<!--
  Command palette (⌘K / Ctrl+K, or `/`): jump to any file or folder, or run an action.
  ui-sdk Command inside a Dialog. Global actions are in `globals` below; screens contribute context actions
  through `registerActions` (palette-actions.svelte.ts).
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import Bot from '@lucide/svelte/icons/bot';
  import Clock from '@lucide/svelte/icons/clock';
  import Copy from '@lucide/svelte/icons/copy';
  import FolderPlus from '@lucide/svelte/icons/folder-plus';
  import Home from '@lucide/svelte/icons/house';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import Keyboard from '@lucide/svelte/icons/keyboard';
  import Link from '@lucide/svelte/icons/link';
  import Search from '@lucide/svelte/icons/search';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import SettingsIcon from '@lucide/svelte/icons/settings';
  import SunMoon from '@lucide/svelte/icons/sun-moon';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Upload from '@lucide/svelte/icons/upload';
  import {
    Command, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandItemIcon, CommandItemText,
    CommandList, CommandSeparator, type CommandData, type CommandDataItem,
  } from '@ui-sdk/svelte/command';
  import { Dialog as UiDialog, DialogBackdrop, DialogContent, DialogTitle } from '@ui-sdk/svelte/dialog';
  import { Icon, Kbd, type IconComponent } from '#lib/components/index.ts';
  import { store } from '#lib/mock/index.ts';
  import { colorScheme } from '#lib/preferences.ts';
  import { copyText, uploadFiles } from './actions.ts';
  import ItemIcon from './ItemIcon.svelte';
  import { contextActions, type PaletteAction } from './palette-actions.svelte.ts';
  import { displayKey } from './shortcuts.ts';
  import { ui } from './ui.svelte.ts';

  let query = $state('');

  type Act = Omit<PaletteAction, 'id' | 'when'>;

  function toggleTheme() {
    const dark = document.documentElement.style.colorScheme
      ? document.documentElement.style.colorScheme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    colorScheme.set(dark ? 'light' : 'dark', { reason: 'press' });
  }

  const here = () => store.folder(ui.currentFolderId) ?? store.root;

  /** Global actions, available everywhere. A registered action with the same id replaces one of these. */
  const globals: Record<string, Act> = {
    'act:new-folder': { label: 'New folder', icon: FolderPlus, keywords: ['create', 'mkdir'], shortcut: 'n', run: () => ui.newFolder() },
    'act:upload': { label: 'Upload files', icon: Upload, keywords: ['push', 'add'], run: uploadFiles },
    'act:files': { label: 'Go to My files', icon: Home, keywords: ['root', 'home'], shortcut: 'g f', run: () => goto('/files') },
    'act:recent': { label: 'Go to Recent', icon: Clock, shortcut: 'g r', run: () => goto('/recent') },
    'act:shared': { label: 'Go to Shared with links', icon: Link, keywords: ['shares', 'links'], shortcut: 'g s', run: () => goto('/shared') },
    'act:trash': { label: 'Go to Trash', icon: Trash2, keywords: ['deleted'], shortcut: 'g t', run: () => goto('/trash') },
    'act:settings': { label: 'Go to Settings', icon: SettingsIcon, keywords: ['profile', 'account', 'preferences'], run: () => goto('/settings') },
    'act:agent': { label: 'Agent setup', icon: Bot, shortcut: 'g a', keywords: ['cli', 'folio', 'install', 'claude', 'skill'], run: () => goto('/settings/agent') },
    'act:tokens': { label: 'API tokens', icon: KeyRound, keywords: ['token', 'key', 'bearer', 'fol_'], run: () => goto('/settings/tokens') },
    'act:admin': { label: 'Admin', icon: ShieldCheck, keywords: ['users', 'invites', 'storage'], run: () => goto('/admin') },
    'act:theme': { label: 'Toggle theme', icon: SunMoon, keywords: ['dark', 'light', 'color scheme', 'appearance'], run: toggleTheme },
    'act:copy-path': { label: 'Copy current folder path', icon: Copy, keywords: ['pwd'], run: () => void copyText(store.pathOf(here()), 'path') },
    'act:shortcuts': { label: 'Keyboard shortcuts', icon: Keyboard, keywords: ['help', 'keys', 'hotkeys'], shortcut: '?', run: () => (ui.shortcuts = true) },
  };

  /** Contributed actions first (they replace globals with the same id), then the remaining globals. */
  const contributed = $derived(contextActions());
  const actions: Record<string, Act> = $derived({
    ...globals,
    ...Object.fromEntries(contributed.map((a) => [a.id, a])),
  });
  const contextIds = $derived(contributed.map((a) => a.id));
  const globalIds = $derived(Object.keys(actions).filter((id) => !contextIds.includes(id)));

  const cmd = (id: string): CommandDataItem => ({ value: id, label: actions[id].label, keywords: actions[id].keywords });

  const items: CommandData = $derived([
    ...(contextIds.length ? [{ type: 'group', label: 'This page', items: contextIds.map(cmd) }] : []),
    { type: 'group', label: 'Actions', items: globalIds.map(cmd) },
    {
      type: 'group',
      label: 'Files and folders',
      items: store.all().map(({ item, path }) => ({
        value: `item:${item.id}`,
        label: item.name,
        keywords: [path, item.description ?? ''].filter(Boolean),
      })),
    },
  ] as CommandData);

  const suggested: CommandData = $derived([
    ...(contextIds.length ? [{ type: 'group', label: 'This page', items: contextIds.map(cmd) }] : []),
    { type: 'group', label: 'Recent', items: store.recent(5).map((f) => ({ value: `item:${f.id}`, label: f.name })) },
    {
      type: 'group',
      label: 'Actions',
      items: ['act:new-folder', 'act:upload', 'act:theme', 'act:trash'].filter((id) => !contextIds.includes(id)).map(cmd),
    },
  ] as CommandData);

  function searchAll() {
    ui.palette = false;
    void goto(`/search?q=${encodeURIComponent(query.trim())}`);
  }

  function onAction(value: string) {
    ui.palette = false;
    if (value.startsWith('item:')) {
      const item = store.item(value.slice(5));
      if (item) void goto(store.hrefOf(item));
    } else actions[value]?.run();
  }

  $effect(() => {
    if (ui.palette) query = '';
  });
</script>

{#snippet commandItem(c: CommandDataItem)}
  {@const item = c.value.startsWith('item:') ? store.item(c.value.slice(5)) : undefined}
  {@const act = actions[c.value]}
  <CommandItem value={c.value} label={c.label} keywords={c.keywords} shortcut={undefined}>
    <CommandItemIcon>
      {#if item}<ItemIcon {item} size={20} />{:else if act}<Icon icon={act.icon} size="sm" />{:else}<Icon icon={Search} size="sm" />{/if}
    </CommandItemIcon>
    <CommandItemText>{c.label}</CommandItemText>
    {#if item}
      <span class="path">{store.pathOf(item).replace(/\/[^/]*$/, '') || '/'}</span>
    {:else if act?.shortcut}
      <span class="path">{displayKey(act.shortcut)}</span>
    {/if}
  </CommandItem>
{/snippet}

{#snippet list(entries: CommandData)}
  {#each entries as entry, i (typeof entry === 'string' ? entry : 'type' in entry ? `${entry.type}-${i}` : entry.value)}
    {#if typeof entry === 'string'}
      {@render commandItem({ value: entry, label: entry })}
    {:else if 'type' in entry}
      {#if entry.type === 'separator'}
        <CommandSeparator />
      {:else}
        <CommandGroup>
          <CommandGroupLabel>{entry.label}</CommandGroupLabel>
          {@render list(entry.items)}
        </CommandGroup>
      {/if}
    {:else}
      {@render commandItem(entry)}
    {/if}
  {/each}
{/snippet}

<UiDialog bind:open={ui.palette}>
  <DialogBackdrop />
  <DialogContent class="palette" aria-label="Command palette">
    <DialogTitle class="sr">Command palette</DialogTitle>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="wrap" onkeydown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && query.trim()) searchAll(); }}>
    <Command {items} emptyItems={suggested} {onAction} bind:query>
      <div data-slot="row">
        <Icon icon={Search} size="sm" />
        <CommandInput aria-label="Search files, folders and actions" placeholder="Jump to a file or run an action…" />
      </div>
      <CommandEmpty>Nothing matches “{query}”.</CommandEmpty>
      <CommandList>
        {#snippet children(state)}
          {@render list(state.items)}
        {/snippet}
      </CommandList>
    </Command>
    {#if query.trim()}
      <button type="button" class="all" onclick={searchAll}>
        <Icon icon={Search} size="sm" />
        <span>Search all files for “{query.trim()}”</span>
        <Kbd>{displayKey('mod+enter')}</Kbd>
      </button>
    {/if}
    </div>
  </DialogContent>
</UiDialog>

<style>
  :global(.palette) {
    width: min(var(--width-reading), calc(100vw - var(--space-8)));
    padding: 0;
    overflow: hidden;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg);
  }
  :global(.palette .sr) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .all {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    height: var(--control-md);
    padding-inline: var(--space-4);
    font: var(--type-ui);
    color: var(--color-fg-muted);
    text-align: start;
    background: var(--color-bg-subtle);
    border: 0;
    border-top: 1px solid var(--color-border);
    cursor: pointer;
  }
  .all:hover {
    color: var(--color-fg);
  }
  .all span {
    flex: 1;
  }
  .path {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
</style>
