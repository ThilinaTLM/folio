<script lang="ts">
  import { Alert, Close, Info, Success, Warning } from '#lib/icons/index.ts';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';

  const icons = {
    info: Info,
    success: Success,
    warning: Warning,
    danger: Alert,
  } as const;

  let {
    tone = 'info',
    title,
    onclose,
    action,
    children,
  }: {
    tone?: 'info' | 'success' | 'warning' | 'danger';
    title?: string;
    /** Shows a dismiss button. */
    onclose?: () => void;
    action?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<div data-slot="banner" data-tone={tone} role={tone === 'danger' ? 'alert' : 'status'}>
  <Icon icon={icons[tone]} size="md" />
  <div data-slot="banner-body">
    {#if title}<strong>{title}</strong>{/if}
    {#if children}<div>{@render children()}</div>{/if}
  </div>
  {#if action}<div data-slot="banner-action">{@render action()}</div>{/if}
  {#if onclose}<IconButton icon={Close} label="Dismiss" size="sm" onclick={onclose} />{/if}
</div>
