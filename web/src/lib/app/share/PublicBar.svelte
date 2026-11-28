<!-- Minimal top bar of a public share: wordmark, who shared, permission, expiry, theme. No app chrome. -->
<script lang="ts">
  import Clock from '@lucide/svelte/icons/clock';
  import Eye from '@lucide/svelte/icons/eye';
  import MessageSquare from '@lucide/svelte/icons/message-square';
  import Pencil from '@lucide/svelte/icons/pencil';
  import { Badge } from '#lib/components/index.ts';
  import ColorSchemeSwitch from '#lib/components/ColorSchemeSwitch.svelte';
  import Wordmark from '#lib/components/Wordmark.svelte';
  import type { Share } from '#lib/mock/index.ts';
  import { store } from '#lib/mock/index.ts';
  import { DAY, expiryLabel } from './share.ts';

  let { share }: { share: Share } = $props();

  const icons = { view: Eye, comment: MessageSquare, edit: Pencil } as const;
  const tone = { view: 'neutral', comment: 'info', edit: 'accent' } as const;
  const soon = $derived(!!share.expiresAt && new Date(share.expiresAt).getTime() - Date.now() < DAY);
  const owner = $derived(store.user(share.createdBy)?.name ?? 'Someone');
</script>

<header>
  <div class="left">
    <Wordmark />
    <span class="by">Shared by <strong>{owner}</strong></span>
  </div>
  <div class="right">
    <Badge tone={tone[share.permission]} icon={icons[share.permission]}>
      {share.permission === 'view' ? 'View only' : share.permission === 'comment' ? 'Can comment' : 'Can edit'}
    </Badge>
    {#if share.expiresAt}
      <Badge tone={soon ? 'warning' : 'neutral'} icon={Clock}>Expires {expiryLabel(share.expiresAt)}</Badge>
    {/if}
    <ColorSchemeSwitch />
  </div>
</header>

<style>
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
    min-height: calc(var(--control-md) + var(--space-4) * 2);
    padding: var(--space-2) var(--space-8);
    background: var(--color-surface);
    border-bottom: 1px solid var(--color-border);
  }
  .left,
  .right {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }
  .by {
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .by strong {
    font-weight: var(--weight-strong);
    color: var(--color-fg);
  }
</style>
