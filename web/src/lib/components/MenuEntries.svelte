<!--
  Renders MenuEntry[] as ui-sdk menu parts. Shared by Menu, ContextMenu and app/ContextMenu so items are drawn once.
  An entry's `shortcut` is a display hint only: this never registers a key handler (the app owns shortcuts).
-->
<script lang="ts">
  import { ChevronRight } from '#lib/icons/index.ts';
  import {
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuItemIcon,
    MenuSeparator,
    MenuSub,
    MenuSubContent,
    MenuSubTrigger,
  } from '@ui-sdk/svelte/menu';
  import { displayKey } from '#lib/keys.ts';
  import ActionGrid from './ActionGrid.svelte';
  import Icon from './Icon.svelte';
  import type { MenuEntry } from './Menu.svelte';

  let { items }: { items: MenuEntry[] } = $props();

  /** Menus whose entries carry a `group` render as an action grid; everything else is a plain list. */
  const grid = $derived(
    items.some((e) => (e.type ?? 'item') === 'item' && 'group' in e && e.group),
  );

  type Node = MenuEntry | { type: 'group'; label: string; items: MenuEntry[] };

  /** A `label` entry opens a group holding the entries after it, up to the next separator or label (MenuGroupLabel must live in a MenuGroup). */
  function nodes(list: MenuEntry[]): Node[] {
    const out: Node[] = [];
    let group: Extract<Node, { type: 'group' }> | null = null;
    for (const entry of list) {
      if (entry.type === 'label') {
        group = { type: 'group', label: entry.label, items: [] };
        out.push(group);
      } else if (entry.type === 'separator') {
        group = null;
        out.push(entry);
      } else if (group) group.items.push(entry);
      else out.push(entry);
    }
    return out;
  }
</script>

{#snippet entries(list: MenuEntry[])}
  {#each nodes(list) as entry, i (i)}
    {#if entry.type === 'separator'}
      <MenuSeparator />
    {:else if entry.type === 'group'}
      <MenuGroup>
        <MenuGroupLabel>{entry.label}</MenuGroupLabel>
        {@render entries(entry.items)}
      </MenuGroup>
    {:else if entry.type === 'label'}
      <!-- unreachable: labels are turned into groups by nodes() -->
    {:else if entry.type === 'sub'}
      <MenuSub>
        <MenuSubTrigger>
          {#if entry.icon}<MenuItemIcon><Icon icon={entry.icon} size="sm" /></MenuItemIcon>{/if}
          {entry.label}
          <Icon icon={ChevronRight} size="sm" data-trailing />
        </MenuSubTrigger>
        <MenuSubContent>{@render entries(entry.items)}</MenuSubContent>
      </MenuSub>
    {:else}
      <MenuItem
        value={entry.value}
        disabled={entry.disabled}
        data-variant={entry.danger ? 'danger' : undefined}
        aria-keyshortcuts={entry.shortcut}
      >
        {#if entry.icon}<MenuItemIcon><Icon icon={entry.icon} size="sm" /></MenuItemIcon>{/if}
        {entry.label}
        {#if entry.shortcut}<span data-slot="menu-shortcut">{displayKey(entry.shortcut)}</span>{/if}
      </MenuItem>
    {/if}
  {/each}
{/snippet}

{#if grid}
  <ActionGrid {items} />
{:else}
  {@render entries(items)}
{/if}
