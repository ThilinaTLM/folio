<script module lang="ts">
  import type { IconGlyph as MenuIcon } from './Icon.svelte';
  import type { FileKind } from '#lib/kinds.ts';

  export type MenuGroup = 'tiles' | 'swatches' | 'rows';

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
        /**
         * Action-grid placement. Any entry with a `group` turns the whole menu into an action grid (ActionGrid.svelte):
         * `tiles` = icon-only buttons in titled sections (a `label` entry starts a section; the hovered one is named in
         * its header), `swatches` = a row of colour dots (needs `color`), `rows` = labelled list rows at the bottom
         * (the default for ungrouped entries of a grid menu). Menus with no `group` stay plain lists.
         */
        group?: MenuGroup;
        /** Tiles: draw a folder or a file of this kind (tinted, like the graph) instead of `icon`. */
        art?: 'folder' | FileKind;
        /** Swatches: any CSS colour, e.g. `var(--color-folder-red)`. */
        color?: string;
        /** Swatches: this one is the current choice. */
        current?: boolean;
        /** One line of help, shown with the label when the tile is highlighted. */
        hint?: string;
      }
    | { type: 'separator' }
    | { type: 'label'; label: string }
    | { type: 'sub'; label: string; icon?: MenuIcon; items: MenuEntry[] };
</script>

<script lang="ts">
  import { ChevronDown } from '#lib/icons/index.ts';
  import { Menu as UiMenu, MenuContent, MenuTrigger } from '@ui-sdk/svelte/menu';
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
