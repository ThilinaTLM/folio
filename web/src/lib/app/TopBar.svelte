<script lang="ts">
  import { goto } from '$app/navigation';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import Search from '@lucide/svelte/icons/search';
  import LogOut from '@lucide/svelte/icons/log-out';
  import Settings from '@lucide/svelte/icons/settings';
  import Shield from '@lucide/svelte/icons/shield';
  import Sun from '@lucide/svelte/icons/sun-moon';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Avatar, Icon, IconButton, Kbd, LogoMark, Menu, type MenuEntry, Tooltip, Wordmark } from '#lib/components/index.ts';
  import { store } from '#lib/mock/index.ts';
  import { colorScheme } from '#lib/preferences.ts';
  import type { ColorSchemeValue } from '@ui-sdk/core';
  import { ui } from './ui.svelte.ts';

  const me = $derived(store.me);

  const menu: MenuEntry[] = [
    { type: 'label', label: 'Account' },
    { value: 'settings', label: 'Settings', icon: Settings },
    { value: 'admin', label: 'Admin', icon: Shield },
    {
      type: 'sub', label: 'Theme', icon: Sun,
      items: [
        { value: 'theme:system', label: 'System' },
        { value: 'theme:light', label: 'Light' },
        { value: 'theme:dark', label: 'Dark' },
      ],
    },
    { type: 'separator' },
    { value: 'sign-out', label: 'Sign out', icon: LogOut },
  ];

  function onAction(value: string) {
    if (value.startsWith('theme:')) colorScheme.set(value.slice(6) as ColorSchemeValue, { reason: 'press' });
    else if (value === 'settings') void goto('/settings');
    else if (value === 'admin') void goto('/admin');
    else if (value === 'sign-out') toast('Signing out is not wired up in the mock');
  }
</script>

<header class="topbar">
  <span class="nav-toggle">
    <Tooltip text="Open navigation">
      {#snippet child(props)}
        <IconButton {...props} icon={PanelLeft} label="Open navigation" onclick={() => (ui.nav = true)} />
      {/snippet}
    </Tooltip>
  </span>
  <a class="brand" href="/files" aria-label="folio, my files"><LogoMark size={28} /><Wordmark /></a>

  <button type="button" class="search" onclick={() => (ui.palette = true)} aria-label="Search files and folders" aria-keyshortcuts="Control+K Meta+K">
    <Icon icon={Search} size="sm" />
    <span>Search files and folders</span>
    <Kbd keys="mod+k" />
  </button>

  <span class="end">
    <Menu variant="ghost" iconOnly aria-label="Account menu" align="end" items={menu} {onAction}>
      {#snippet trigger()}<Avatar name={me.name} size="sm" />{/snippet}
    </Menu>
  </span>
</header>

<style>
  .topbar {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-2) var(--space-4);
    background: var(--color-bg);
    border-bottom: 1px solid var(--color-border);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    width: calc(var(--sidebar-width) - var(--space-8));
    text-decoration: none;
  }
  .search {
    display: flex;
    flex: 0 1 var(--width-reading); /* search field max width */
    align-items: center;
    gap: var(--space-2);
    height: var(--control-md);
    padding-inline: var(--space-3);
    font: var(--type-ui);
    color: var(--color-fg-subtle);
    text-align: start;
    background: var(--color-surface);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-sm);
    cursor: text;
  }
  .search:hover {
    border-color: var(--color-fg-subtle);
  }
  .search span {
    flex: 1;
  }
  .end {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-inline-start: auto;
  }
  .nav-toggle {
    display: none;
  }
  @media (max-width: 900px) {
    .nav-toggle {
      display: inline-flex;
    }
    .brand {
      width: auto;
    }
    .brand :global(.wordmark) {
      display: none;
    }
    .search {
      flex: 1;
    }
    .search :global(kbd) {
      display: none;
    }
  }
</style>
