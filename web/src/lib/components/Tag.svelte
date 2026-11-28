<script lang="ts">
  import { Close } from '#lib/icons/index.ts';
  import type { Snippet } from 'svelte';
  import Icon, { type IconGlyph } from './Icon.svelte';

  let {
    icon,
    onremove,
    removeLabel = 'Remove',
    children,
  }: {
    icon?: IconGlyph;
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
      <Icon icon={Close} size="sm" />
    </button>
  {/if}
</span>
