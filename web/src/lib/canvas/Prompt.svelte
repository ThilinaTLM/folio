<!--
  The prompt: the search field in the top-left island, beside home. Collapsed it names where you are;
  ⌘K, `/` or a click opens the command palette under it: jump to any file or folder (by name or
  path), or run an action. Screens add actions with `registerActions` (lib/app/palette-actions.svelte.ts).
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import {
    Clock,
    Copy,
    FilePlus,
    FolderPlus,
    Home,
    Keyboard,
    Link,
    Search,
    Settings,
    ShieldCheck,
    SunMoon,
    Trash,
    Upload,
  } from '#lib/icons/index.ts';
  import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandGroupLabel,
    CommandInput,
    CommandItem,
    CommandItemIcon,
    CommandItemText,
    CommandList,
    type CommandData,
    type CommandDataItem,
  } from '@ui-sdk/svelte/command';
  import { Icon, Kbd, type IconGlyph } from '#lib/components/index.ts';
  import ItemIcon from '#lib/app/ItemIcon.svelte';
  import { copyText, uploadFiles } from '#lib/app/actions.ts';
  import { contextActions } from '#lib/app/palette-actions.svelte.ts';
  import { displayKey } from '#lib/app/shortcuts.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { store, type Item } from '#lib/store/index.ts';
  import { newDocument, toggleTheme } from './nav.ts';

  let { here }: { here: Item } = $props();

  let query = $state('');
  let root = $state<HTMLDivElement>();

  type Act = {
    label: string;
    icon: IconGlyph;
    keywords?: string[];
    shortcut?: string;
    run: () => void;
  };
  const globals: Record<string, Act> = {
    'act:new-folder': {
      label: 'New folder',
      icon: FolderPlus,
      keywords: ['create', 'mkdir'],
      shortcut: 'n',
      run: () => ui.newFolder(),
    },
    'act:new-doc': {
      label: 'New document',
      icon: FilePlus,
      keywords: ['markdown', 'create', 'write'],
      run: newDocument,
    },
    'act:upload': {
      label: 'Upload files',
      icon: Upload,
      keywords: ['add'],
      shortcut: 'u',
      run: uploadFiles,
    },
    'act:files': {
      label: 'Go home',
      icon: Home,
      keywords: ['root', 'my files'],
      shortcut: 'g h',
      run: () => goto('/files'),
    },
    'act:recent': {
      label: 'Recent',
      icon: Clock,
      keywords: ['changed', 'latest'],
      shortcut: 'g r',
      run: () => goto('/recent'),
    },
    'act:shared': {
      label: 'Shared links',
      icon: Link,
      keywords: ['shares', 'links'],
      shortcut: 'g s',
      run: () => goto('/shared'),
    },
    'act:trash': {
      label: 'Trash',
      icon: Trash,
      keywords: ['deleted', 'restore'],
      shortcut: 'g t',
      run: () => goto('/trash'),
    },
    'act:settings': {
      label: 'Settings',
      icon: Settings,
      keywords: ['profile', 'account', 'password'],
      run: () => goto('/settings'),
    },
    'act:admin': {
      label: 'Admin',
      icon: ShieldCheck,
      keywords: ['users', 'invites', 'storage'],
      run: () => goto('/admin'),
    },
    'act:theme': {
      label: 'Toggle theme',
      icon: SunMoon,
      keywords: ['dark', 'light', 'appearance'],
      run: toggleTheme,
    },
    'act:copy-path': {
      label: 'Copy path',
      icon: Copy,
      keywords: ['pwd'],
      run: () => void copyText(store.pathOf(here), 'path'),
    },
    'act:shortcuts': {
      label: 'Keyboard shortcuts',
      icon: Keyboard,
      keywords: ['help', 'keys'],
      shortcut: '?',
      run: () => (ui.shortcuts = true),
    },
  };

  const contributed = $derived(contextActions());
  /** Admin is only offered to admins. */
  const visibleGlobals = $derived(
    Object.fromEntries(
      Object.entries(globals).filter(([id]) => id !== 'act:admin' || store.me?.role === 'admin'),
    ),
  );
  const actions: Record<string, Act> = $derived({
    ...visibleGlobals,
    ...Object.fromEntries(contributed.map((a) => [a.id, a])),
  });
  const contextIds = $derived(contributed.map((a) => a.id));
  const globalIds = $derived(Object.keys(actions).filter((id) => !contextIds.includes(id)));
  const cmd = (id: string): CommandDataItem => ({
    value: id,
    label: actions[id].label,
    keywords: actions[id].keywords,
  });

  const items: CommandData = $derived([
    ...(contextIds.length ? [{ type: 'group', label: 'Here', items: contextIds.map(cmd) }] : []),
    {
      type: 'group',
      label: 'Files and folders',
      items: store.all().map(({ item, path }) => ({
        value: `item:${item.id}`,
        label: item.name,
        keywords: [path, item.description ?? ''].filter(Boolean),
      })),
    },
    { type: 'group', label: 'Actions', items: globalIds.map(cmd) },
  ] as CommandData);

  const suggested: CommandData = $derived([
    ...(contextIds.length
      ? [{ type: 'group', label: 'Here', items: contextIds.slice(0, 4).map(cmd) }]
      : []),
    {
      type: 'group',
      label: 'Pinned',
      items: store.pinned().map((i) => ({ value: `item:${i.id}`, label: i.name })),
    },
    {
      type: 'group',
      label: 'Recent',
      items: store
        .recent(8)
        .filter((f) => !f.pinnedAt)
        .slice(0, 5)
        .map((f) => ({ value: `item:${f.id}`, label: f.name })),
    },
  ] as CommandData);

  function onAction(value: string) {
    ui.palette = false;
    if (value.startsWith('item:')) {
      const item = store.item(value.slice(5));
      if (item) void goto(store.hrefOf(item));
    } else actions[value]?.run();
  }

  $effect(() => {
    if (!ui.palette) return;
    query = '';
    queueMicrotask(() => root?.querySelector('input')?.focus());
    const outside = (e: PointerEvent) => !root?.contains(e.target as Node) && (ui.palette = false);
    addEventListener('pointerdown', outside, true);
    return () => removeEventListener('pointerdown', outside, true);
  });

  const location = $derived(here.id === store.rootId ? 'My files' : here.name);
</script>

{#snippet commandItem(c: CommandDataItem)}
  {@const item = c.value.startsWith('item:') ? store.item(c.value.slice(5)) : undefined}
  {@const act = actions[c.value]}
  <CommandItem value={c.value} label={c.label} keywords={c.keywords}>
    <CommandItemIcon>
      {#if item}<ItemIcon {item} size={20} />{:else if act}<Icon icon={act.icon} size="sm" />{/if}
    </CommandItemIcon>
    <CommandItemText>{c.label}</CommandItemText>
    {#if item}
      <span class="aside">{store.pathOf(item).replace(/\/[^/]*$/, '') || '/'}</span>
    {:else if act?.shortcut}
      <span class="aside">{displayKey(act.shortcut)}</span>
    {/if}
  </CommandItem>
{/snippet}

{#snippet list(entries: CommandData)}
  {#each entries as entry, i (typeof entry === 'string' ? entry : 'type' in entry ? `${entry.type}-${i}` : entry.value)}
    {#if typeof entry === 'string'}
      {@render commandItem({ value: entry, label: entry })}
    {:else if 'type' in entry}
      {#if entry.type === 'group' && entry.items.length}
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

<div class="prompt" bind:this={root} data-open={ui.palette ? '' : undefined}>
  <button
    type="button"
    class="pill"
    onclick={() => (ui.palette = !ui.palette)}
    aria-label="Open the command palette (in {location})"
    aria-keyshortcuts="Meta+K Control+K"
    aria-expanded={ui.palette}
  >
    <Icon icon={Search} size="sm" />
    <ItemIcon item={here} size={16} />
    <span class="where">{location}</span>
    <Kbd>{displayKey('mod+k')}</Kbd>
  </button>
  {#if ui.palette}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="pod panel" onkeydown={(e) => e.key === 'Escape' && !query && (ui.palette = false)}>
      <Command {items} emptyItems={suggested} {onAction} bind:query>
        <div class="row">
          <Icon icon={Search} size="sm" />
          <CommandInput
            aria-label="Go to a file or folder, or run an action"
            placeholder="Go to… or do…"
          />
          <Kbd>esc</Kbd>
        </div>
        <CommandEmpty>Nothing matches “{query}”.</CommandEmpty>
        <CommandList>
          {#snippet children(state)}{@render list(state.items)}{/snippet}
        </CommandList>
      </Command>
    </div>
  {/if}
</div>

<style>
  .prompt {
    position: relative;
    display: flex;
    min-width: 0;
  }
  /* A quiet field inside the island: as tall as the tools beside it. */
  .pill {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    width: 16rem; /* field geometry: room for a folder name and the shortcut */
    max-width: 100%;
    height: var(--control-tool);
    padding-inline: var(--space-2) var(--space-1);
    font: var(--type-ui);
    color: var(--color-fg-subtle);
    background: var(--color-bg-subtle);
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    cursor: text;
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      color var(--duration-fast) var(--ease-standard);
  }
  .pill:hover,
  .pill[aria-expanded='true'] {
    color: var(--color-fg-muted);
    border-color: var(--color-border-strong);
  }
  .pill :global([data-slot='kbd']) {
    margin-inline-start: auto;
    height: 18px; /* keycap geometry: fits the field */
    background: transparent;
  }
  .where {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--color-fg);
  }
  @media (max-width: 640px) {
    .pill {
      width: auto;
    }
    .pill :global([data-slot='kbd']) {
      display: none;
    }
  }
  /* The palette opens under the island, aligned with the field. */
  .panel {
    position: absolute;
    top: calc(
      100% + var(--space-1) + 1px + var(--space-2)
    ); /* past the island's padding and edge */
    left: 0;
    flex-direction: column;
    align-items: stretch;
    width: min(var(--width-reading), calc(100vw - var(--space-8) - var(--control-tool)));
    padding: 0;
    border-radius: var(--radius);
    box-shadow: var(--shadow-float);
    overflow: hidden;
    animation: grow var(--duration-slow) var(--ease-standard);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding-inline: var(--space-4) var(--space-3);
    border-bottom: 1px solid var(--color-border);
    color: var(--color-fg-muted);
  }
  .row :global([data-slot='command-input']) {
    flex: 1;
    height: calc(var(--control-md) + var(--space-3));
    font: var(--type-body);
    color: var(--color-fg);
    background: transparent;
    border: 0;
    outline: none;
  }
  .panel :global([data-slot='command-list']) {
    max-height: min(60vh, 28rem);
    overflow: auto;
    padding: var(--space-1);
  }
  .aside {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  @keyframes grow {
    from {
      opacity: 0;
      translate: 0 4px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .panel {
      animation: none;
    }
  }
</style>
