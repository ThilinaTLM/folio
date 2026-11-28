<script module lang="ts">
  import type { IconComponent as MenuIcon } from './Icon.svelte';

  export type MenuEntry =
    | {
        type?: 'item';
        value: string;
        label: string;
        icon?: MenuIcon;
        /** Display hint like `mod+d`, shown per platform (⌘D / Ctrl D). Never registers a key handler: wire the shortcut with defineShortcut. */
        shortcut?: string;
        danger?: boolean;
        disabled?: boolean;
      }
    | { type: 'separator' }
    | { type: 'label'; label: string }
    | { type: 'sub'; label: string; icon?: MenuIcon; items: MenuEntry[] };
</script>

<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import {
    Menu as UiMenu,
    MenuContent,
    MenuTrigger,
  } from '@ui-sdk/svelte/menu';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';
  import MenuEntries from './MenuEntries.svelte';

  let {
    items,
    label,
    icon,
    iconOnly = false,
    variant = 'secondary',
    size = 'md',
    align = 'start',
    side = 'bottom',
    onAction,
    open = $bindable(false),
    onOpenChange,
    trigger,
    'aria-label': ariaLabel,
  }: {
    items: MenuEntry[];
    /** Trigger text. */
    label?: string;
    /** Trigger icon. With `iconOnly` the trigger is a square button and needs `aria-label`. */
    icon?: MenuIcon;
    iconOnly?: boolean;
    variant?: 'primary' | 'secondary' | 'ghost';
    size?: 'sm' | 'md';
    align?: 'start' | 'center' | 'end';
    side?: 'top' | 'bottom' | 'left' | 'right';
    onAction?: (value: string) => void;
    /** Controlled open state (`bind:open`). */
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    /** Custom trigger content (replaces label and icon). */
    trigger?: Snippet;
    'aria-label'?: string;
  } = $props();

</script>

<UiMenu bind:open {onAction} {onOpenChange}>
  <MenuTrigger
    data-variant={variant}
    data-size={size}
    data-icon-only={iconOnly ? '' : undefined}
    aria-label={ariaLabel}
  >
    {#if trigger}
      {@render trigger()}
    {:else}
      <span data-slot="button-content">
        {#if icon}<Icon {icon} size="sm" />{/if}
        {#if label && !iconOnly}{label}{/if}
        {#if !iconOnly}<Icon icon={ChevronDown} size="sm" data-caret />{/if}
      </span>
    {/if}
  </MenuTrigger>
  <MenuContent {align} {side} sideOffset={6}><MenuEntries {items} /></MenuContent>
</UiMenu>
