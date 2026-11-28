<!--
  CSV grid: A1 column letters, row numbers, sticky header row and row-number column.
  Click / shift-click / drag / arrow keys select a range (shown as an A1 ref in the toolbar).
  Edit mode (`editable`): Enter or F2 edits a cell, typing replaces it, Delete clears, add/remove row/column.
  Not virtualised: the mock sheets are tens of rows; a real one would window the <tbody>.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import MessageSquarePlus from '@lucide/svelte/icons/message-square-plus';
  import Rows3 from '@lucide/svelte/icons/rows-3';
  import Columns3 from '@lucide/svelte/icons/columns-3';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
  import ArrowRightToLine from '@lucide/svelte/icons/arrow-right-to-line';
  import { Button, IconButton, Kbd, Separator } from '#lib/components/index.ts';
  import { colName, inBox, parseRange, rangeRef, type Box, type Sel } from './anchors.ts';
  import { parseCsv, toCsv } from './csv.ts';

  let {
    value = $bindable(''),
    editable = false,
    selection = $bindable(null),
    ranges = [],
    active = null,
    reveal = 0,
    oncomment,
  }: {
    value?: string;
    editable?: boolean;
    selection?: Sel | null;
    /** A1 ranges of open threads. */
    ranges?: string[];
    /** The selected thread's range. */
    active?: string | null;
    reveal?: number;
    oncomment?: () => void;
  } = $props();

  const grid = $derived(parseCsv(value));
  const nCols = $derived(Math.max(1, ...grid.map((r) => r.length)));
  const nRows = $derived(grid.length);

  interface Cur {
    ar: number;
    ac: number;
    fr: number;
    fc: number;
  }
  let cur = $state<Cur | null>(null);
  let editing = $state<{ r: number; c: number; text: string } | null>(null);
  let dragging = false;
  let scroller: HTMLDivElement;

  const box = $derived<Box | null>(
    cur ? { r1: Math.min(cur.ar, cur.fr), c1: Math.min(cur.ac, cur.fc), r2: Math.max(cur.ar, cur.fr), c2: Math.max(cur.ac, cur.fc) } : null,
  );
  const ref = $derived(box ? rangeRef(box) : null);
  const commented = $derived(ranges.map(parseRange).filter((b): b is Box => !!b));
  const activeBox = $derived(active ? parseRange(active) : null);

  function setCur(next: Cur | null) {
    cur = next;
    selection = next ? { type: 'cells', range: rangeRef({ r1: Math.min(next.ar, next.fr), c1: Math.min(next.ac, next.fc), r2: Math.max(next.ar, next.fr), c2: Math.max(next.ac, next.fc) }) } : null;
  }
  // The parent clears the selection after a comment is posted.
  $effect(() => {
    if (selection === null && untrack(() => cur)) cur = null;
  });

  const cell = (r: number, c: number) => grid[r]?.[c] ?? '';
  const isNum = (v: string) => /^-?[\d,]*\.?\d+%?$/.test(v.trim());

  function write(mut: (g: string[][]) => void) {
    const g = grid.map((r) => Array.from({ length: nCols }, (_, i) => r[i] ?? ''));
    mut(g);
    value = toCsv(g);
  }

  function startEdit(r: number, c: number, text = cell(r, c)) {
    if (!editable) return;
    editing = { r, c, text };
  }
  function commit(move?: 'down' | 'right') {
    if (!editing) return;
    const { r, c, text } = editing;
    editing = null;
    if (text !== cell(r, c)) write((g) => (g[r][c] = text));
    if (move) go(r + (move === 'down' ? 1 : 0), c + (move === 'right' ? 1 : 0), false);
    scroller?.focus();
  }
  function go(r: number, c: number, extend: boolean) {
    const fr = Math.max(0, Math.min(nRows - 1, r));
    const fc = Math.max(0, Math.min(nCols - 1, c));
    setCur(extend && cur ? { ...cur, fr, fc } : { ar: fr, ac: fc, fr, fc });
    tick().then(() => scroller?.querySelector(`[data-r="${fr}"][data-c="${fc}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }

  function onkeydown(e: KeyboardEvent) {
    if (editing) return;
    const f = cur ? { r: cur.fr, c: cur.fc } : { r: 0, c: 0 };
    const mod = e.metaKey || e.ctrlKey;
    switch (e.key) {
      case 'ArrowDown': return stop(e, () => go(f.r + 1, f.c, e.shiftKey));
      case 'ArrowUp': return stop(e, () => go(f.r - 1, f.c, e.shiftKey));
      case 'ArrowRight': return stop(e, () => go(f.r, f.c + 1, e.shiftKey));
      case 'ArrowLeft': return stop(e, () => go(f.r, f.c - 1, e.shiftKey));
      case 'Home': return stop(e, () => go(mod ? 0 : f.r, 0, e.shiftKey));
      case 'End': return stop(e, () => go(mod ? nRows - 1 : f.r, nCols - 1, e.shiftKey));
      case 'Enter':
      case 'F2':
        if (editable && cur) stop(e, () => startEdit(cur!.fr, cur!.fc));
        return;
      case 'Delete':
      case 'Backspace':
        if (editable && box) stop(e, () => write((g) => { for (let r = box!.r1; r <= box!.r2; r++) for (let c = box!.c1; c <= box!.c2; c++) g[r][c] = ''; }));
        return;
      case 'a':
        if (mod) stop(e, () => setCur({ ar: 0, ac: 0, fr: nRows - 1, fc: nCols - 1 }));
        return;
      case 'c':
        if (mod && box) {
          const tsv = grid.slice(box.r1, box.r2 + 1).map((r) => Array.from({ length: box!.c2 - box!.c1 + 1 }, (_, i) => r[box!.c1 + i] ?? '').join('\t')).join('\n');
          void navigator.clipboard?.writeText(tsv);
        }
        return;
    }
    if (editable && cur && !mod && !e.altKey && e.key.length === 1) stop(e, () => startEdit(cur!.fr, cur!.fc, e.key));
  }
  function stop(e: Event, fn: () => void) {
    e.preventDefault();
    fn();
  }

  function down(e: PointerEvent, r: number, c: number) {
    if (editing) commit();
    if (e.button !== 0) return;
    dragging = true;
    if (e.shiftKey && cur) setCur({ ...cur, fr: r, fc: c });
    else setCur({ ar: r, ac: c, fr: r, fc: c });
    scroller.focus({ preventScroll: true });
  }
  function enter(r: number, c: number) {
    if (dragging && cur) setCur({ ...cur, fr: r, fc: c });
  }

  // Add / remove, relative to the focused cell.
  const addRow = () => { const at = (box?.r2 ?? nRows - 1) + 1; write((g) => g.splice(at, 0, Array(nCols).fill(''))); go(at, cur?.fc ?? 0, false); };
  const addCol = () => { const at = (box?.c2 ?? nCols - 1) + 1; write((g) => g.forEach((r) => r.splice(at, 0, ''))); go(cur?.fr ?? 0, at, false); };
  const delRows = () => { if (!box || nRows - (box.r2 - box.r1 + 1) < 1) return; write((g) => g.splice(box!.r1, box!.r2 - box!.r1 + 1)); go(Math.min(box.r1, nRows - 2), box.c1, false); };
  const delCols = () => { if (!box || nCols - (box.c2 - box.c1 + 1) < 1) return; write((g) => g.forEach((r) => r.splice(box!.c1, box!.c2 - box!.c1 + 1))); go(box.r1, Math.min(box.c1, nCols - 2), false); };

  function focusSelect(node: HTMLInputElement) {
    node.focus();
    node.setSelectionRange(node.value.length, node.value.length);
  }

  $effect(() => {
    void reveal;
    const b = activeBox;
    if (!b) return;
    tick().then(() => scroller?.querySelector(`[data-r="${b.r1}"][data-c="${b.c1}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }));
  });
</script>

<svelte:window onpointerup={() => (dragging = false)} />

<div class="sheet">
  <div class="bar" role="toolbar" aria-label="Sheet toolbar">
    <output class="ref" aria-label="Selected range">{ref ?? 'No selection'}</output>
    <span class="val" class:hint={!cur}>
      {#if cur && box && ref && box.r1 === box.r2 && box.c1 === box.c2}
        {cell(box.r1, box.c1) || 'empty'}
      {:else if cur}
        {(box!.r2 - box!.r1 + 1) * (box!.c2 - box!.c1 + 1)} cells
      {:else}
        Click a cell, shift-click or drag a range, or use the arrow keys
      {/if}
    </span>
    {#if editable}
      <IconButton size="sm" icon={ArrowDownToLine} label="Add row below" onclick={addRow} />
      <IconButton size="sm" icon={ArrowRightToLine} label="Add column right" onclick={addCol} />
      <IconButton size="sm" icon={Rows3} label="Remove row" disabled={!cur || nRows < 2} onclick={delRows} />
      <IconButton size="sm" icon={Columns3} label="Remove column" disabled={!cur || nCols < 2} onclick={delCols} />
      <Separator orientation="vertical" />
    {/if}
    <Button size="sm" icon={MessageSquarePlus} disabled={!cur} onclick={oncomment}>Comment <Kbd>c</Kbd></Button>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="scroll"
    bind:this={scroller}
    role="grid"
    tabindex="0"
    aria-label="Spreadsheet, {nRows} rows by {nCols} columns"
    aria-rowcount={nRows}
    aria-colcount={nCols}
    {onkeydown}
  >
    <table>
      <thead>
        <tr>
          <th class="corner" scope="col"><span class="visually-hidden">Row</span></th>
          {#each { length: nCols } as _, c (c)}
            <th
              scope="col"
              class="col"
              data-in={box && box.c1 <= c && box.c2 >= c ? '' : undefined}
              onpointerdown={(e) => { if (e.button === 0) setCur({ ar: 0, ac: e.shiftKey && cur ? cur.ac : c, fr: nRows - 1, fc: c }); }}>{colName(c)}</th
            >
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each grid as _, r (r)}
          <tr>
            <th
              scope="row"
              class="rn"
              data-in={box && box.r1 <= r && box.r2 >= r ? '' : undefined}
              onpointerdown={(e) => { if (e.button === 0) setCur({ ar: r, ac: 0, fr: r, fc: nCols - 1 }); }}>{r + 1}</th
            >
            {#each { length: nCols } as __, c (c)}
              {@const v = cell(r, c)}
              <td
                role="gridcell"
                data-r={r}
                data-c={c}
                data-header={r === 0 ? '' : undefined}
                data-num={r > 0 && isNum(v) ? '' : undefined}
                data-sel={box && inBox(box, r, c) ? '' : undefined}
                data-focus={cur && cur.fr === r && cur.fc === c ? '' : undefined}
                data-commented={commented.some((b) => inBox(b, r, c)) ? '' : undefined}
                data-active={activeBox && inBox(activeBox, r, c) ? '' : undefined}
                aria-selected={box && inBox(box, r, c) ? 'true' : undefined}
                onpointerdown={(e) => down(e, r, c)}
                onpointerenter={() => enter(r, c)}
                ondblclick={() => startEdit(r, c)}
              >
                {#if editing && editing.r === r && editing.c === c}
                  <input
                    class="cell-input"
                    aria-label="Edit {colName(c)}{r + 1}"
                    bind:value={editing.text}
                    use:focusSelect
                    onblur={() => commit()}
                    onkeydown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') { e.preventDefault(); commit('down'); }
                      else if (e.key === 'Tab') { e.preventDefault(); commit('right'); }
                      else if (e.key === 'Escape') { editing = null; scroller.focus(); }
                    }}
                  />
                {:else}{v}{/if}
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  .sheet {
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
    overflow: hidden;
    max-height: 100%;
  }
  :global([data-bare]) .sheet {
    border-radius: var(--radius-md);
    box-shadow: none;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2);
    border-bottom: 1px solid var(--color-border);
  }
  .ref {
    min-width: calc(var(--control-md) * 2); /* fits "AA100:AB200" without jumping */
    padding-inline: var(--space-2);
    height: var(--control-sm);
    display: inline-flex;
    align-items: center;
    background: var(--color-bg-subtle);
    border-radius: var(--radius-sm);
    font: var(--type-code);
  }
  .val {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font: var(--type-ui);
  }
  .val.hint {
    color: var(--color-fg-subtle);
  }
  .scroll {
    flex: 1;
    min-height: 0;
    max-height: 70dvh; /* when stacked on narrow screens the page scrolls instead */
    overflow: auto;
    outline: none;
    scroll-padding: var(--control-sm) calc(var(--control-md) + var(--space-2)) 0 var(--control-md);
  }
  .sheet:has(.scroll:focus-visible) {
    outline: 2px solid var(--color-focus);
    outline-offset: -2px;
  }
  table {
    border-collapse: separate;
    border-spacing: 0;
    font: var(--type-ui);
    user-select: none;
  }
  th,
  td {
    height: var(--control-sm);
    padding: 0 var(--space-3);
    white-space: nowrap;
    border-inline-end: 1px solid var(--color-border);
    border-bottom: 1px solid var(--color-border);
  }
  td {
    min-width: 9rem; /* spreadsheet column geometry (intrinsic) */
    max-width: 24rem; /* spreadsheet column geometry (intrinsic) */
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: cell;
  }
  td[data-num] {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }
  td[data-header] {
    font: var(--type-label);
    background: var(--color-bg-subtle);
  }
  thead th {
    position: sticky;
    top: 0;
    z-index: var(--z-sticky);
    background: var(--color-bg-subtle);
    color: var(--color-fg-muted);
    font: var(--type-caption);
    text-align: center;
  }
  tbody th {
    position: sticky;
    inset-inline-start: 0;
    z-index: 1;
    min-width: var(--control-md);
    background: var(--color-bg-subtle);
    color: var(--color-fg-subtle);
    font: var(--type-caption);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  .corner {
    inset-inline-start: 0;
    z-index: calc(var(--z-sticky) + 1);
  }
  thead .corner {
    position: sticky;
  }
  th.col,
  th.rn {
    cursor: pointer;
  }
  th[data-in] {
    background: var(--color-accent-subtle);
    color: var(--color-accent-text);
  }
  td[data-commented] {
    background: var(--color-warning-subtle);
  }
  td[data-sel] {
    background: var(--color-accent-subtle);
  }
  td[data-active] {
    background: var(--color-warning-subtle);
    box-shadow: inset 0 0 0 1px var(--color-warning);
  }
  td[data-focus] {
    box-shadow: inset 0 0 0 2px var(--color-accent); /* 2px = focus ring width */
  }
  .cell-input {
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0 var(--space-3);
    border: 0;
    outline: 2px solid var(--color-accent);
    outline-offset: -2px; /* inside the cell */
    background: var(--color-surface);
    color: var(--color-fg);
    font: var(--type-ui);
    user-select: text;
  }
  td:has(.cell-input) {
    padding: 0;
    overflow: visible;
  }
</style>
