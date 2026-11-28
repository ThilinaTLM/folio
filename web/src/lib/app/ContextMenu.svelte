<!--
  One context menu per screen. Call `menu.show(event, entries, onAction)` from an `oncontextmenu` handler.
  Built on ui-sdk's menu controller, anchored at the pointer; items come from the shared MenuEntries renderer.
-->
<script lang="ts">
  import { createMenuController, Menu, MenuContent } from '@ui-sdk/svelte/menu';
  import { MenuEntries, type MenuEntry } from '#lib/components/index.ts';

  const menu = createMenuController<MenuEntry[]>();
  let handler: (value: string) => void = () => {};

  /** Opens at the pointer (or at the focused element for keyboard-invoked menus). */
  export function show(event: MouseEvent, entries: MenuEntry[], onAction: (value: string) => void) {
    event.preventDefault();
    handler = onAction;
    const anchor =
      event.clientX || event.clientY
        ? { x: event.clientX, y: event.clientY }
        : (event.currentTarget as HTMLElement);
    void menu.open({ payload: entries, anchor });
  }
</script>

<Menu controller={menu} onAction={(v) => handler(v)}>
  <MenuContent>
    {#snippet children(state)}
      <MenuEntries items={(state.payload ?? []) as MenuEntry[]} />
    {/snippet}
  </MenuContent>
</Menu>
