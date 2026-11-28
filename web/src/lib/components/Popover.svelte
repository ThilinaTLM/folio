<script lang="ts">
  import { Close } from '#lib/icons/index.ts';
  import {
    Popover as UiPopover,
    PopoverClose,
    PopoverContent,
    PopoverDescription,
    PopoverTitle,
    PopoverTrigger,
  } from '@ui-sdk/svelte/popover';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    open = $bindable(false),
    title,
    description,
    trigger,
    triggerLabel,
    variant = 'secondary',
    size = 'md',
    side = 'bottom',
    align = 'start',
    children,
  }: {
    open?: boolean;
    title?: string;
    description?: string;
    /** Custom trigger content. */
    trigger?: Snippet;
    /** Plain text trigger. */
    triggerLabel?: string;
    variant?: 'primary' | 'secondary' | 'ghost';
    size?: 'sm' | 'md';
    side?: 'top' | 'bottom' | 'left' | 'right';
    align?: 'start' | 'center' | 'end';
    children?: Snippet;
  } = $props();
</script>

<UiPopover bind:open>
  <PopoverTrigger data-variant={variant} data-size={size}>
    <span data-slot="button-content">
      {#if trigger}{@render trigger()}{:else}{triggerLabel}{/if}
    </span>
  </PopoverTrigger>
  <PopoverContent {side} {align} sideOffset={8}>
    {#if title}
      <div data-slot="popover-head">
        <PopoverTitle>{title}</PopoverTitle>
        <PopoverClose data-variant="ghost" data-size="sm" data-icon-only="" aria-label="Close">
          <Icon icon={Close} size="sm" />
        </PopoverClose>
      </div>
    {/if}
    {#if description}<PopoverDescription>{description}</PopoverDescription>{/if}
    {@render children?.()}
  </PopoverContent>
</UiPopover>
