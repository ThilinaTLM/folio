<script lang="ts">
  import { Key, Lock, Palette, Settings, User } from '#lib/icons/index.ts';
  import { Icon, SectionNav } from '#lib/components/index.ts';
  import { Sheet } from '#lib/canvas/index.ts';

  import Appearance from './settings/Appearance.svelte';
  import Password from './settings/Password.svelte';
  import Tokens from './settings/Tokens.svelte';
  import Profile from './settings/Profile.svelte';

  let { section = 'profile' }: { section?: string } = $props();
  const views = {
    profile: Profile,
    password: Password,
    tokens: Tokens,
    appearance: Appearance,
  } as const;
  const Section = $derived(views[section as keyof typeof views] ?? Profile);

  const sections = [
    { href: '/settings/profile', label: 'Profile', icon: User },
    { href: '/settings/password', label: 'Password', icon: Lock },
    { href: '/settings/tokens', label: 'Access tokens', icon: Key },
    { href: '/settings/appearance', label: 'Appearance', icon: Palette },
  ];
</script>

<Sheet title="Settings" size="wide">
  {#snippet glyph()}<Icon icon={Settings} size="sm" />{/snippet}
  <div class="cols">
    <SectionNav
      aria-label="Settings sections"
      items={sections}
      current={`/settings/${section}`}
      responsive
    />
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
