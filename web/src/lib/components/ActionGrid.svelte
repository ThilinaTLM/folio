<!--
  The action grid: item menus drawn as icon-over-label tiles, a row of colour swatches and compact rows for the rest.
  Renders inside a ui-sdk MenuContent (MenuEntries picks it when entries carry a `group`), so it keeps the menu's roles,
  typeahead, Enter/Space and Esc; this adds 2D arrows: ←/→ along a block, ↑/↓ to the nearest item in the next row.
    tiles     frequent, safe actions. The shortcut lives in the tile's tooltip.
    swatches  one-tap choices by colour (folder colour).
    rows      everything else, last: destructive or secondary, so danger is never a tile beside safe ones.
  `label` entries become caption headers; separators are ignored (blocks are separated by the grid itself).
-->
<script lang="ts">
  import { MenuItem, MenuItemIcon } from '@ui-sdk/svelte/menu';
  import { Tooltip, TooltipContent, TooltipShortcut, TooltipTrigger } from '@ui-sdk/svelte/tooltip';
  import { displayKey } from '#lib/keys.ts';
  import Icon from './Icon.svelte';
  import type { MenuEntry, MenuGroup } from './Menu.svelte';

  let { items }: { items: MenuEntry[] } = $props();

  type Item = Extract<MenuEntry, { value: string }>;
  type Block = { group: MenuGroup; title?: string; items: Item[] };

  /** Consecutive entries of one group form a block; rows are gathered into one block at the bottom. */
  const blocks = $derived.by(() => {
    const out: Block[] = [];
    const rows: Item[] = [];
    let title: string | undefined;
    for (const e of items) {
      if (e.type === 'label') title = e.label;
      else if (e.type === 'separator' || e.type === 'sub') continue;
      else if (!e.group || e.group === 'rows') rows.push(e);
      else {
        const last = out.at(-1);
        if (last && last.group === e.group && !title) last.items.push(e);
        else out.push({ group: e.group, title, items: [e] });
        title = undefined;
      }
    }
    if (rows.length)
      out.push({ group: 'rows', title: out.length ? undefined : title, items: rows });
    return out;
  });

  const ITEM = '[data-slot="menu-item"]:not([data-disabled])';

  /** 2D navigation. Left/right walk a tile or swatch block; up/down jump to the nearest item in the adjacent row. */
  function onkeydown(e: KeyboardEvent) {
    const { key } = e;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return;
    const from = (e.target as HTMLElement).closest<HTMLElement>(ITEM);
    const root = e.currentTarget as HTMLElement;
    if (!from) return;
    const all = [...root.querySelectorAll<HTMLElement>(ITEM)];
    const block = from.closest('[data-block]')!;
    let next: HTMLElement | undefined;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      if (block.getAttribute('data-block') === 'rows') {
        // a list row has no sideways move; don't let the menu treat it as "close"
        e.preventDefault();
        return e.stopPropagation();
      }
      const row = all.filter((el) => el.closest('[data-block]') === block);
      const i = row.indexOf(from) + (key === 'ArrowRight' ? 1 : -1);
      next = row[(i + row.length) % row.length];
    } else {
      const down = key === 'ArrowDown';
      const rect = (el: HTMLElement) => el.getBoundingClientRect();
      const at = rect(from);
      const cx = at.left + at.width / 2;
      // distinct rows below/above, nearest first; wrap to the far end like the menu's own loop
      const tops = [...new Set(all.map((el) => Math.round(rect(el).top)))].sort((a, b) => a - b);
      const mine = Math.round(at.top);
      const idx = tops.indexOf(mine);
      const target = tops[(idx + (down ? 1 : -1) + tops.length) % tops.length];
      if (tops.length < 2) return;
      next = all
        .filter((el) => Math.round(rect(el).top) === target)
        .sort(
          (a, b) =>
            Math.abs(rect(a).left + rect(a).width / 2 - cx) -
            Math.abs(rect(b).left + rect(b).width / 2 - cx),
        )[0];
    }
    e.preventDefault();
    e.stopPropagation();
    next?.focus();
  }
</script>

{#snippet face(it: Item, group: MenuGroup)}
  {#if group === 'swatches'}
    <span class="swatch" style:--_c={it.color} data-none={it.color ? undefined : ''}></span>
  {:else}
    {#if it.icon}<MenuItemIcon><Icon icon={it.icon} size="sm" /></MenuItemIcon>{/if}
    {it.label}
    {#if group === 'rows' && it.shortcut}<span data-slot="menu-shortcut"
        >{displayKey(it.shortcut)}</span
      >{/if}
  {/if}
{/snippet}

{#snippet item(it: Item, group: MenuGroup)}
  {@const tip = group !== 'rows' && (group === 'swatches' || it.shortcut || it.hint)}
  {#if tip}
    <Tooltip delay={400} shortcut={it.shortcut}>
      <TooltipTrigger>
        {#snippet render({ props })}
          <MenuItem
            {...props}
            value={it.value}
            label={it.label}
            disabled={it.disabled}
            aria-label={group === 'swatches' ? it.label : undefined}
            aria-keyshortcuts={it.shortcut}
            data-current={it.current ? '' : undefined}
          >
            {@render face(it, group)}
          </MenuItem>
        {/snippet}
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={6} collisionPadding={12} data-rich="">
        <span class="tip-head"
          ><span class="tip-title">{it.label}</span>{#if it.shortcut}<TooltipShortcut />{/if}</span
        >
        {#if it.hint}<span class="tip-hint">{it.hint}</span>{/if}
      </TooltipContent>
    </Tooltip>
  {:else}
    <MenuItem
      value={it.value}
      label={it.label}
      disabled={it.disabled}
      data-variant={it.danger ? 'danger' : undefined}
      aria-keyshortcuts={it.shortcut}
    >
      {@render face(it, group)}
    </MenuItem>
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="action-grid" {onkeydown}>
  {#each blocks as b, i (i)}
    {#if b.title}<div class="ag-title">{b.title}</div>{/if}
    <div
      class="ag-block"
      data-block={b.group}
      style:--_cols={Math.min(b.items.length, b.group === 'swatches' ? 5 : 4)}
    >
      {#each b.items as it (it.value)}{@render item(it, b.group)}{/each}
    </div>
  {/each}
</div>
