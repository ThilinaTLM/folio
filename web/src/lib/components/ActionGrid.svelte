<!--
  The action grid: item menus as sections of icon-only buttons, a row of colour swatches and labelled rows for the
  rest. Renders inside a ui-sdk MenuContent (MenuEntries picks it when entries carry a `group`), so it keeps the
  menu's roles, typeahead, Enter/Space and Esc; this adds 2D arrows: ←/→ along a section, ↑/↓ to the nearest item in
  the next row.
    tiles     frequent, safe actions, icon only. A `label` entry before them titles the section; the highlighted
              button's name (and shortcut) shows at the right of that title, so nothing needs a tooltip.
    swatches  one-tap choices by colour (folder colour).
    rows      everything else, last and labelled: destructive or secondary, so danger is never an icon beside safe
              ones.
  Separators are ignored (sections are separated by the grid itself).
-->
<script lang="ts">
  import { MenuItem, MenuItemIcon } from '@ui-sdk/svelte/menu';
  import { displayKey } from '#lib/keys.ts';
  import FileIcon from './FileIcon.svelte';
  import FolderIcon from './FolderIcon.svelte';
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

  /** One column count for every icon section of the menu (at most 4; 5 swatches), so sections line up. */
  const tileCols = $derived(
    Math.min(
      4,
      Math.max(1, ...blocks.filter((b) => b.group === 'tiles').map((b) => b.items.length)),
    ),
  );
  const columns = (b: Block) => (b.group === 'swatches' ? Math.min(5, b.items.length) : tileCols);

  /** The highlighted button (pointer or keyboard), named in its section's header. */
  let now = $state<{ block: number; value: string } | null>(null);
  const nowItem = $derived(
    now ? blocks[now.block]?.items.find((i) => i.value === now!.value) : null,
  );
  function track(e: Event) {
    const el = (e.target as Element).closest<HTMLElement>('[data-slot="menu-item"]');
    const block = el?.closest<HTMLElement>('[data-index]');
    if (!el || !block) return;
    const i = Number(block.dataset.index);
    if (blocks[i]?.group === 'rows') return void (now = null);
    now = { block: i, value: el.dataset.value ?? '' };
  }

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
  {:else if group === 'tiles'}
    {#if it.art === 'folder'}<FolderIcon size={20} />
    {:else if it.art}<FileIcon kind={it.art} size={20} />
    {:else if it.icon}<MenuItemIcon><Icon icon={it.icon} size="md" /></MenuItemIcon>{/if}
  {:else}
    {#if it.icon}<MenuItemIcon><Icon icon={it.icon} size="sm" /></MenuItemIcon>{/if}
    {it.label}
    {#if it.shortcut}<span data-slot="menu-shortcut">{displayKey(it.shortcut)}</span>{/if}
  {/if}
{/snippet}

{#snippet item(it: Item, group: MenuGroup)}
  <MenuItem
    value={it.value}
    label={it.label}
    disabled={it.disabled}
    aria-label={group === 'rows' ? undefined : it.label}
    aria-keyshortcuts={it.shortcut}
    data-value={it.value}
    data-variant={it.danger ? 'danger' : undefined}
    data-current={it.current ? '' : undefined}
  >
    {@render face(it, group)}
  </MenuItem>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="action-grid"
  {onkeydown}
  onpointerover={track}
  onfocusin={track}
  onpointerleave={() => (now = null)}
>
  {#each blocks as b, i (i)}
    {#if b.group !== 'rows'}
      <div class="ag-head">
        {#if b.title}<span class="ag-title">{b.title}</span>{/if}
        {#if now?.block === i && nowItem}
          <span class="ag-now" aria-hidden="true"
            >{nowItem.label}{#if nowItem.shortcut}<kbd>{displayKey(nowItem.shortcut)}</kbd
              >{/if}</span
          >
        {/if}
      </div>
    {/if}
    <div class="ag-block" data-block={b.group} data-index={i} style:--_cols={columns(b)}>
      {#each b.items as it (it.value)}{@render item(it, b.group)}{/each}
    </div>
  {/each}
</div>
