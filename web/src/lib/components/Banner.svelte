<script lang="ts">
  import { Alert, Info, Warning } from '#lib/icons/index.ts';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  const icons = {
    info: Info,
    warning: Warning,
    danger: Alert,
  } as const;

  let {
    tone = 'info',
    title,
    children,
  }: {
    tone?: 'info' | 'warning' | 'danger';
    title?: string;
    children?: Snippet;
  } = $props();
</script>

<div data-slot="banner" data-tone={tone} role={tone === 'danger' ? 'alert' : 'status'}>
  <Icon icon={icons[tone]} size="md" />
  <div data-slot="banner-body">
    {#if title}<strong>{title}</strong>{/if}
    {#if children}<div>{@render children()}</div>{/if}
  </div>
</div>
