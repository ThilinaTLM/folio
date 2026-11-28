<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import Icon, { type IconComponent } from './Icon.svelte';

  let {
    icon,
    onremove,
    removeLabel = 'Remove',
    children,
  }: {
    icon?: IconComponent;
    /** Makes the tag removable. */
    onremove?: () => void;
    removeLabel?: string;
    children: Snippet;
  } = $props();
</script>

<span data-slot="tag">
  {#if icon}<Icon {icon} size="sm" />{/if}
  <span>{@render children()}</span>
  {#if onremove}
    <button type="button" data-slot="tag-remove" aria-label={removeLabel} onclick={onremove}>
      <Icon icon={X} size="sm" />
    </button>
  {/if}
</span>
