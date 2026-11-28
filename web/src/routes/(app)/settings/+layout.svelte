<script lang="ts">
  import { page } from '$app/state';
  import Bot from '@lucide/svelte/icons/bot';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import Lock from '@lucide/svelte/icons/lock';
  import Palette from '@lucide/svelte/icons/palette';
  import User from '@lucide/svelte/icons/user';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { SectionNav } from '#lib/components/index.ts';
  import { defineShortcut } from '#lib/app/shortcuts.ts';

  let { children } = $props();

  const sections = [
    { href: '/settings/profile', label: 'Profile', icon: User },
    { href: '/settings/password', label: 'Password', icon: Lock },
    { href: '/settings/tokens', label: 'API tokens', icon: KeyRound },
    { href: '/settings/agent', label: 'Agent setup', icon: Bot },
    { href: '/settings/appearance', label: 'Appearance', icon: Palette },
  ];

  onMount(() =>
    defineShortcut({ keys: 'g a', description: 'Go to Agent setup', group: 'Navigation', run: () => goto('/settings/agent') }),
  );
</script>

<div class="page">
  <h1>Settings</h1>
  <div class="cols">
    <SectionNav aria-label="Settings sections" items={sections} current={page.url.pathname} responsive />
    <div class="content">{@render children()}</div>
  </div>
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  h1 {
    margin: 0;
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
  }
  .cols {
    display: grid;
    grid-template-columns: var(--width-tile) minmax(0, 1fr);
    gap: var(--space-8);
    align-items: start;
  }
  .cols > :global([data-slot='section-nav']) {
    position: sticky;
    top: 0;
  }
  .content {
    min-width: 0;
  }
  @media (max-width: 760px) {
    .cols {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-6);
    }
    .cols > :global([data-slot='section-nav']) {
      position: static;
    }
  }
</style>
