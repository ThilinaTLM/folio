<script lang="ts">
  import Bot from '@lucide/svelte/icons/bot';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import Lock from '@lucide/svelte/icons/lock';
  import Palette from '@lucide/svelte/icons/palette';
  import User from '@lucide/svelte/icons/user';
  import SettingsIcon from '@lucide/svelte/icons/settings';
  import { Icon, SectionNav } from '#lib/components/index.ts';
  import { Sheet } from '#lib/canvas/index.ts';


  import Agent from './settings/Agent.svelte';
  import Appearance from './settings/Appearance.svelte';
  import Password from './settings/Password.svelte';
  import Profile from './settings/Profile.svelte';
  import Tokens from './settings/Tokens.svelte';

  let { section = 'profile' }: { section?: string } = $props();
  const views = { profile: Profile, password: Password, tokens: Tokens, agent: Agent, appearance: Appearance } as const;
  const Section = $derived(views[section as keyof typeof views] ?? Profile);

  const sections = [
    { href: '/settings/profile', label: 'Profile', icon: User },
    { href: '/settings/password', label: 'Password', icon: Lock },
    { href: '/settings/tokens', label: 'API tokens', icon: KeyRound },
    { href: '/settings/agent', label: 'Agent setup', icon: Bot },
    { href: '/settings/appearance', label: 'Appearance', icon: Palette },
  ];

</script>

<Sheet title="Settings" size="wide">
  {#snippet glyph()}<Icon icon={SettingsIcon} size="sm" />{/snippet}
  <div class="cols">
    <SectionNav aria-label="Settings sections" items={sections} current={`/settings/${section}`} responsive />
    <div class="content"><Section /></div>
  </div>
</Sheet>

<style>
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
