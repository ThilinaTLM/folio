<script lang="ts">
  import { Close } from '#lib/icons/index.ts';
  import {
    Drawer as UiDrawer,
    DrawerBackdrop,
    DrawerClose,
    DrawerContent,
    DrawerDescription,
    DrawerTitle,
    DrawerTrigger,
  } from '@ui-sdk/svelte/drawer';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    open = $bindable(false),
    title,
    description,
    side = 'end',
    size = 'panel',
    trigger,
    triggerLabel,
    triggerVariant = 'secondary',
    children,
    footer,
  }: {
    open?: boolean;
    title: string;
    description?: string;
    side?: 'start' | 'end' | 'bottom';
    /** Width of a side drawer: `panel` = --width-panel, `reading` = --width-reading (long text). */
    size?: 'panel' | 'reading';
    trigger?: Snippet;
    triggerLabel?: string;
    triggerVariant?: 'primary' | 'secondary' | 'ghost';
    children?: Snippet;
    footer?: Snippet;
  } = $props();
</script>

<UiDrawer bind:open {side}>
  {#if trigger || triggerLabel}
    <DrawerTrigger data-variant={triggerVariant} data-size="md">
      <span data-slot="button-content">
        {#if trigger}{@render trigger()}{:else}{triggerLabel}{/if}
      </span>
    </DrawerTrigger>
  {/if}
  <DrawerBackdrop />
  <DrawerContent data-side={side} data-size={size}>
    <header data-slot="dialog-header">
      <div>
        <DrawerTitle>{title}</DrawerTitle>
        {#if description}<DrawerDescription>{description}</DrawerDescription>{/if}
      </div>
      <DrawerClose data-variant="ghost" data-size="sm" data-icon-only="" aria-label="Close">
        <Icon icon={Close} size="sm" />
      </DrawerClose>
    </header>
    {#if children}<div data-slot="dialog-body">{@render children()}</div>{/if}
    {#if footer}<footer data-slot="dialog-footer">{@render footer()}</footer>{/if}
  </DrawerContent>
</UiDrawer>
