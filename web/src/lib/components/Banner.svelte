<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Info from '@lucide/svelte/icons/info';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';

  const icons = {
    info: Info,
    success: CircleCheck,
    warning: TriangleAlert,
    danger: CircleAlert,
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
  {#if onclose}<IconButton icon={X} label="Dismiss" size="sm" onclick={onclose} />{/if}
</div>
