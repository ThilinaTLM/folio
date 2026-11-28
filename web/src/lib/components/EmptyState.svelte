<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon, { type IconGlyph } from './Icon.svelte';

  let {
    title,
    description,
    icon,
    illustration,
    actions,
    children,
  }: {
    title: string;
    description?: string;
    /** An icon (lib/icons) in a paper tile. */
    icon?: IconGlyph;
    /** Custom illustration (e.g. a folder icon). Replaces `icon`. */
    illustration?: Snippet;
    actions?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<div data-slot="empty-state">
  {#if illustration}
    <div data-slot="empty-state-art">{@render illustration()}</div>
  {:else if icon}
    <div data-slot="empty-state-art" data-tile><Icon {icon} size="md" /></div>
  {/if}
  <h3>{title}</h3>
  {#if description}<p>{description}</p>{/if}
  {@render children?.()}
  {#if actions}<div data-slot="empty-state-actions">{@render actions()}</div>{/if}
</div>
