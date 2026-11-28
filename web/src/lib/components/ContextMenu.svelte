<!--
  Context-menu mode of Menu: wraps an area; the menu opens at the pointer on right-click or long press, and from the
  keyboard with Shift+F10 / the ContextMenu key (the area gets a tab stop). Same items and look as Menu.
  For menus opened from code (rows that share one menu), use app/ContextMenu.svelte instead.
-->
<script lang="ts">
  import { Menu as UiMenu, MenuContent, MenuContextTrigger } from '@ui-sdk/svelte/menu';
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import MenuEntries from './MenuEntries.svelte';
  import type { MenuEntry } from './Menu.svelte';

  let {
    items,
    onAction,
    open = $bindable(false),
    onOpenChange,
    disabled = false,
    children,
    ...rest
  }: Omit<HTMLAttributes<HTMLElement>, 'children'> & {
    items: MenuEntry[];
    onAction?: (value: string) => void;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    /** Leave the browser's own context menu available. */
    disabled?: boolean;
    /** The area that listens for the right-click. */
    children?: Snippet;
  } = $props();
</script>

<UiMenu bind:open {onAction} {onOpenChange}>
  <MenuContextTrigger tabindex={0} {disabled} {...rest}>{@render children?.()}</MenuContextTrigger>
  <MenuContent><MenuEntries {items} /></MenuContent>
</UiMenu>
