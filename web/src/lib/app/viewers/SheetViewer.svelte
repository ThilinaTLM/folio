<!--
  CSV grid on RevoGrid (lazy-loaded web component): A1 column letters, a frozen header row (row 1), row numbers,
  range selection, virtualised rows and columns, column resize and auto-fit (double-click the edge).
  Edit mode (`editable`): Enter / F2 / typing edits a cell (alt+enter adds a line break), Delete clears, copy / cut /
  paste as tab-separated text, undo and redo (mod+z, mod+shift+z), insert and delete rows and columns.
  Sort and filter are views: the file keeps its order until "Apply sort", which is an edit like any other.
  Right-click a row or column header for the action grid.
  The grid only ever sees rows of text: parsing, quoting and the delimiter live in csv.ts, edits in sheet-model.ts.
  Pure: `value` is the CSV text (two-way), `onchange` fires after each edit.
-->
<script module lang="ts">
  let loading: Promise<unknown> | null = null;
  let Editor: unknown;

  /** Loads RevoGrid once, only when a sheet opens; its injected styles carry our CSP nonce. */
  function loadGrid(): Promise<unknown> {
    loading ??= import('@revolist/revogrid/loader').then(async (m) => {
      const [{ cspNonce }, { ImeTextEditor }, { createEditor }] = await Promise.all([
        import('#lib/app/csp.ts'),
        import('@revolist/revogrid'),
        import('./sheet-editor.ts'),
      ]);
      Editor = createEditor(ImeTextEditor as never);
      const nonce = cspNonce();
      if (nonce) m.setNonce(nonce);
      m.defineCustomElements();
      await customElements.whenDefined('revo-grid');
    });
    loading.catch(() => (loading = null));
    return loading;
  }
</script>

<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import {
    ArrowDown,
    ArrowDownToLine,
    ArrowLeftToLine,
    ArrowRightToLine,
    ArrowUp,
    ArrowUpToLine,
    Columns,
    Redo,
    Rows,
    Search,
    Undo,
  } from '#lib/icons/index.ts';
  import Tool from '#lib/canvas/Tool.svelte';
  import ContextMenu from '#lib/app/ContextMenu.svelte';
  import {
    Button,
    IconButton,
    SearchInput,
    Spinner,
    type MenuEntry,
  } from '#lib/components/index.ts';
  import HeaderTools from './HeaderTools.svelte';
  import Tray from './Tray.svelte';
  import { colName, rangeRef } from './cells.ts';
  import { formatTable, parseTable, type CsvTable, type Delimiter } from './csv.ts';
  import {
    buildView,
    clearCells,
    deleteCols,
    deleteRows,
    findCells,
    insertCols,
    insertRows,
    parseTsv,
    rangeToTsv,
    reorderRows,
    setCells,
    sortOrder,
    widthOf,
    type SortSpec,
  } from './sheet-model.ts';

  let {
    value = $bindable(''),
    editable = false,
    delimiter,
    onchange,
  }: {
    value?: string;
    editable?: boolean;
    /** Force the delimiter (from the file name: `.tsv` is tab); else it is detected from the content. */
    delimiter?: Delimiter;
    onchange?: (value: string) => void;
  } = $props();

  const load = (text: string): CsvTable => {
    const t = parseTable(text, delimiter);
    return t.rows.length ? t : { ...t, rows: [['']], raw: [] };
  };

  // ---- the document: an immutable table, with undo and redo as lists of tables ----
  let table = $state.raw<CsvTable>(untrack(() => load(value)));
  let lastValue = untrack(() => value);
  let past = $state.raw<CsvTable[]>([]);
  let future = $state.raw<CsvTable[]>([]);
  const HISTORY = 200;

  const nCols = $derived(widthOf(table));
  const nRows = $derived(table.rows.length);

  /** A new `value` from outside (Discard, a reload): start over from it. */
  $effect.pre(() => {
    const v = value;
    untrack(() => {
      if (v === lastValue) return;
      lastValue = v;
      table = load(v);
      past = [];
      future = [];
      sel = null;
    });
  });

  function emit() {
    lastValue = formatTable(table);
    value = lastValue;
    onchange?.(lastValue);
  }
  function commit(next: CsvTable) {
    if (next === table || !editable) return;
    past = [...past.slice(-(HISTORY - 1)), table];
    future = [];
    table = next;
    emit();
  }
  function undo() {
    const prev = past.at(-1);
    if (!prev || !editable) return;
    future = [...future, table];
    past = past.slice(0, -1);
    table = prev;
    emit();
  }
  function redo() {
    const next = future.at(-1);
    if (!next || !editable) return;
    past = [...past, table];
    future = future.slice(0, -1);
    table = next;
    emit();
  }

  // ---- views: sort and filter change what is shown, never the file ----
  let sort = $state<SortSpec | null>(null);
  let filter = $state('');
  let filtering = $state(false);
  const view = $derived(buildView(table, sort, filtering ? filter : ''));
  const shownRows = $derived(view ? view.length : nRows - 1);

  /** Row of the file at visible row `y` (the frozen header row is row 0). */
  const absRow = (y: number, pinned = false) => (pinned ? 0 : view ? (view[y] ?? y + 1) : y + 1);
  const visRow = (r: number) => (r === 0 ? 0 : view ? view.indexOf(r) : r - 1);

  /** Maps a row object the grid hands back to its row in the file. */
  const rowIds = $derived.by(() => {
    const m = new Map<string[], number>();
    table.rows.forEach((row, i) => m.set(row, i));
    return m;
  });

  // ---- selection ----
  interface Sel {
    y1: number;
    y2: number;
    pinned: boolean;
    c1: number;
    c2: number;
  }
  let sel = $state<Sel | null>(null);
  const box = $derived.by(() => {
    if (!sel) return null;
    const a = absRow(sel.y1, sel.pinned);
    const b = absRow(sel.y2, sel.pinned);
    return { r1: Math.min(a, b), r2: Math.max(a, b), c1: sel.c1, c2: sel.c2 };
  });
  const ref = $derived(box ? rangeRef(box) : null);
  const cell = (r: number, c: number) => table.rows[r]?.[c] ?? '';
  const single = $derived(!!box && box.r1 === box.r2 && box.c1 === box.c2);

  // ---- the grid ----
  let gridEl = $state<HTMLRevoGridElement>();
  let ready = $state(false);
  let failed = $state(false);
  let host: HTMLDivElement;
  let probe = $state<HTMLDivElement>();
  let rowSize = $state(28);
  let charPx = 8;
  let fontCss = '';
  const sizes = $state.raw<Record<number, number>>({});
  let sizeTick = $state(0);
  let colW = 144;
  const NUM = /^-?[\d,]*\.?\d+%?$/;

  onMount(() => {
    loadGrid().then(
      () => (ready = true),
      () => (failed = true),
    );
  });

  const sortMark = (c: number) => (sort?.col === c ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : '');
  const needle = $derived(filter.trim().toLowerCase());

  const columns = $derived.by(() => {
    void sizeTick;
    return Array.from({ length: nCols }, (_, c) => ({
      prop: c,
      name: colName(c),
      size: sizes[c] ?? colW,
      minSize: 40,
      editor: 'multiline',
      readonly: !editable,
      columnTemplate: (h: (...a: unknown[]) => unknown) =>
        h('div', { class: 'col-label', 'data-col': String(c) }, colName(c) + sortMark(c)),
      cellProperties: ({ model, prop, type }: { model: string[]; prop: number; type: string }) => {
        const v = model[prop as number] ?? '';
        return {
          class: {
            num: type !== 'rowPinStart' && NUM.test(v.trim()),
            found: !!needle && v.toLowerCase().includes(needle),
          },
        };
      },
    }));
  });

  /** Sets up the grid once it exists; later changes are pushed by the effects below. */
  $effect(() => {
    const el = gridEl;
    if (!el) return;
    const css = getComputedStyle(host);
    fontCss = css.font;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    colW = 9 * rem;
    charPx = 8;
    el.range = true;
    el.resize = true;
    el.canFocus = true;
    el.useClipboard = false;
    el.hideAttribution = true;
    el.theme = 'compact';
    el.editors = { multiline: Editor as never };
    el.rowHeaders = {
      size: 3.5 * rem,
      cellTemplate: (h: (...a: unknown[]) => unknown, p: { rowIndex: number; type: string }) =>
        h(
          'span',
          { 'data-row': String(p.type === 'rowPinStart' ? 0 : absRow(p.rowIndex)) },
          String((p.type === 'rowPinStart' ? 0 : absRow(p.rowIndex)) + 1),
        ),
    } as never;
  });
  $effect(() => {
    if (gridEl && probe) gridEl.rowSize = rowSize = probe.offsetHeight || 28;
  });
  $effect(() => {
    if (gridEl) gridEl.readonly = !editable;
  });
  $effect(() => {
    if (gridEl) gridEl.columns = columns as never;
  });
  $effect(() => {
    const el = gridEl;
    if (!el) return;
    const rows = table.rows;
    const v = view;
    untrack(() => {
      el.pinnedTopSource = [rows[0]!];
      el.source = v ? v.map((i) => rows[i]!) : rows.slice(1);
    });
  });

  /** Events from the grid: selection, edits, resize, header clicks. */
  $effect(() => {
    const el = gridEl;
    if (!el) return;
    const on = (name: string, fn: (e: CustomEvent) => void) => {
      el.addEventListener(name, fn as EventListener);
      return () => el.removeEventListener(name, fn as EventListener);
    };
    const off = [
      on('focuscell', (e) => {
        const d = e.detail;
        if (d.colType !== 'rgCol') return;
        const f = d.range ?? { x: d.focus.x, y: d.focus.y, x1: d.focus.x, y1: d.focus.y };
        sel = {
          y1: Math.min(f.y, f.y1),
          y2: Math.max(f.y, f.y1),
          pinned: d.rowType === 'rowPinStart',
          c1: Math.min(f.x, f.x1),
          c2: Math.max(f.x, f.x1),
        };
      }),
      on('setrange', (e) => {
        const d = e.detail;
        if (d.colType && d.colType !== 'rgCol') return;
        sel = {
          y1: Math.min(d.y, d.y1),
          y2: Math.max(d.y, d.y1),
          pinned: d.type === 'rowPinStart',
          c1: Math.min(d.x, d.x1),
          c2: Math.max(d.x, d.x1),
        };
      }),
      on('beforeedit', (e) => {
        e.preventDefault();
        const { model, prop, val } = e.detail as { model: string[]; prop: number; val: unknown };
        const r = rowIds.get(model);
        if (r !== undefined) commit(setCells(table, r, Number(prop), [[String(val ?? '')]]));
      }),
      on('beforerangeedit', (e) => {
        // fill handle: values by visible row and column
        e.preventDefault();
        const d = e.detail as {
          data: Record<number, Record<number, unknown>>;
          models: Record<number, string[] | undefined>;
        };
        let next = table;
        for (const [y, cols] of Object.entries(d.data)) {
          const r = d.models[Number(y)] ? rowIds.get(d.models[Number(y)]!) : undefined;
          if (r === undefined) continue;
          for (const [c, v] of Object.entries(cols))
            next = setCells(next, r, Number(c), [[String(v ?? '')]]);
        }
        commit(next);
      }),
      on('aftercolumnresize', (e) => {
        for (const [i, col] of Object.entries(e.detail as Record<number, { size?: number }>))
          if (col.size) sizes[Number(i)] = col.size;
      }),
      on('headerdblclick', (e) => autoFit(Number((e.detail as { index: number }).index))),
    ];
    return () => off.forEach((f) => f());
  });

  // ---- sizing ----
  let measureCtx: CanvasRenderingContext2D | null = null;
  function autoFit(c: number) {
    measureCtx ??= document.createElement('canvas').getContext('2d');
    if (!measureCtx) return;
    measureCtx.font = fontCss;
    let w = measureCtx.measureText(colName(c) + '  ').width;
    const step = Math.max(1, Math.floor(nRows / 2000));
    for (let r = 0; r < nRows; r += step) {
      const v = table.rows[r]?.[c];
      if (!v) continue;
      const first = v.split('\n', 1)[0]!;
      w = Math.max(w, measureCtx.measureText(first).width);
    }
    sizes[c] = Math.min(640, Math.max(48, Math.ceil(w) + 28));
    sizeTick++;
  }

  // ---- moving around ----
  async function select(r1: number, c1: number, r2 = r1, c2 = c1) {
    const y1 = visRow(r1);
    const y2 = visRow(r2);
    if (y1 >= 0 && y2 >= 0) await selectVisible(r1 === 0, y1, y2, c1, c2);
  }
  /** `y` are visible rows: within the frozen header row, or within the rows below it. */
  async function selectVisible(pinned: boolean, y1: number, y2: number, c1: number, c2: number) {
    const el = gridEl;
    if (!el || y1 < 0 || y2 < 0) return;
    await el.setCellsFocus(
      { x: c1, y: y1 },
      { x: c2, y: y2 },
      'rgCol',
      pinned ? 'rowPinStart' : 'rgRow',
    );
    // the grid raises no event for a selection we set ourselves
    sel = {
      y1: Math.min(y1, y2),
      y2: Math.max(y1, y2),
      pinned,
      c1: Math.min(c1, c2),
      c2: Math.max(c1, c2),
    };
    if (!pinned) await el.scrollToCoordinate({ x: c1, y: y1 });
  }

  // ---- clipboard (tab-separated text, as spreadsheets exchange it) ----
  function copyText(): string | null {
    if (!box) return null;
    if (view && box.r1 !== box.r2) {
      // a sorted or filtered selection copies in the order shown
      const lines: string[] = [];
      for (let y = sel!.y1; y <= sel!.y2; y++)
        lines.push(
          rangeToTsv(table, absRow(y, sel!.pinned), box.c1, absRow(y, sel!.pinned), box.c2),
        );
      return lines.join('\n');
    }
    return rangeToTsv(table, box.r1, box.c1, box.r2, box.c2);
  }
  /** Typing in a real field (the open cell editor, the find box). The grid parks focus in a hidden editor (tabindex -1) while a cell is merely selected: that is not one. */
  const inField = (e: Event) => {
    const f = e.target instanceof HTMLElement ? e.target.closest('input, textarea') : null;
    return !!f && f.getAttribute('tabindex') !== '-1';
  };

  function oncopy(e: ClipboardEvent, cut = false) {
    if (inField(e)) return;
    const text = copyText();
    if (text === null) return;
    e.preventDefault();
    e.stopPropagation();
    e.clipboardData?.setData('text/plain', text);
    if (cut && editable) clearSelection();
  }
  function onpaste(e: ClipboardEvent) {
    if (inField(e)) return;
    e.preventDefault();
    e.stopPropagation();
    const text = e.clipboardData?.getData('text/plain');
    if (!editable || !text || !box) return;
    const block = parseTsv(text);
    if (!block.length) return;
    const fill = block.length === 1 && block[0]!.length === 1 && !single;
    const h = fill ? box.r2 - box.r1 + 1 : block.length;
    const w = fill ? box.c2 - box.c1 + 1 : Math.max(...block.map((r) => r.length));
    const get = (i: number, j: number) => (fill ? block[0]![0]! : (block[i]![j] ?? ''));
    let next = table;
    if (!view) {
      next = setCells(
        next,
        box.r1,
        box.c1,
        Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => get(i, j))),
      );
    } else {
      for (let i = 0; i < h; i++) {
        const y = (sel?.y1 ?? 0) + i;
        if (!sel!.pinned && y >= shownRows) break;
        next = setCells(next, absRow(y, sel!.pinned), box.c1, [
          Array.from({ length: w }, (_, j) => get(i, j)),
        ]);
      }
    }
    commit(next);
    if (!view) void select(box.r1, box.c1, box.r1 + h - 1, box.c1 + w - 1);
  }
  function clearSelection() {
    if (!box) return;
    let next = table;
    if (view && sel) {
      for (let y = sel.y1; y <= sel.y2; y++) {
        const r = absRow(y, sel.pinned);
        next = clearCells(next, r, box.c1, r, box.c2);
      }
    } else next = clearCells(next, box.r1, box.c1, box.r2, box.c2);
    commit(next);
  }

  // ---- structure ----
  const rowSpan = (): [number, number] => (box ? [box.r1, box.r2] : [nRows - 1, nRows - 1]);
  const colSpan = (): [number, number] => (box ? [box.c1, box.c2] : [nCols - 1, nCols - 1]);

  function addRows(where: 'above' | 'below', span = rowSpan()) {
    const n = span[1] - span[0] + 1;
    const at = where === 'above' ? span[0] : span[1] + 1;
    commit(insertRows(table, at, n));
    queueMicrotask(() => void select(at, colSpan()[0]));
  }
  function addCols(where: 'left' | 'right', span = colSpan()) {
    const n = span[1] - span[0] + 1;
    const at = where === 'left' ? span[0] : span[1] + 1;
    commit(insertCols(table, at, n));
    queueMicrotask(() => void select(rowSpan()[0], at));
  }
  function removeRows(span = rowSpan()) {
    let next = table;
    if (view && sel && !sel.pinned) {
      const rows: number[] = [];
      for (let y = sel.y1; y <= sel.y2; y++) rows.push(absRow(y));
      for (const r of rows.sort((a, b) => b - a)) next = deleteRows(next, r, r);
    } else next = deleteRows(table, span[0], span[1]);
    commit(next);
  }
  function removeCols(span = colSpan()) {
    commit(deleteCols(table, span[0], span[1]));
  }
  function applySort() {
    if (!sort) return;
    const order = sortOrder(table, sort.col, sort.dir);
    sort = null;
    commit(reorderRows(table, order));
  }

  // ---- find ----
  let findOpen = $state(false);
  let findAt = $state(0);
  const found = $derived(findOpen && filter ? findCells(table, filter) : []);

  function openFind() {
    findOpen = true;
    queueMicrotask(() => {
      const i = host.querySelector<HTMLInputElement>('.find input');
      i?.focus();
      i?.select();
    });
  }
  function closeFind() {
    findOpen = false;
    filtering = false;
    filter = '';
    findAt = 0;
    gridEl?.focus?.();
    host.querySelector<HTMLElement>('revo-grid [tabindex]')?.focus();
  }
  function stepFind(dir: 1 | -1) {
    if (!found.length) return;
    findAt = (findAt + dir + found.length) % found.length;
    const [r, c] = found[findAt]!;
    void select(r, c);
  }
  $effect(() => {
    void filter;
    findAt = 0;
  });

  // ---- keys and menus ----
  function onkeydown(e: KeyboardEvent) {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      e.stopPropagation();
      return openFind();
    }
    if (inField(e)) return;
    if (mod && e.key.toLowerCase() === 'z' && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      return e.shiftKey ? redo() : undo();
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      e.stopPropagation();
      return redo();
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && editable && box) {
      e.preventDefault();
      e.stopPropagation();
      clearSelection();
    }
  }

  let ctx: ContextMenu;
  const label = (s: string) => ({ type: 'label', label: s }) as const;
  function menuFor(kind: 'col' | 'row' | 'cell', c: number, r: number): MenuEntry[] {
    const items: MenuEntry[] = [];
    if (kind !== 'row') {
      const sc = box && c >= box.c1 && c <= box.c2 ? colSpan() : ([c, c] as [number, number]);
      const n = sc[1] - sc[0] + 1;
      items.push(
        label(n > 1 ? `Columns ${colName(sc[0])}–${colName(sc[1])}` : `Column ${colName(c)}`),
      );
      if (editable) {
        items.push(
          {
            value: `col:left:${sc}`,
            label: 'Insert column left',
            icon: ArrowLeftToLine,
            group: 'tiles',
          },
          {
            value: `col:right:${sc}`,
            label: 'Insert column right',
            icon: ArrowRightToLine,
            group: 'tiles',
          },
        );
      }
      items.push(
        label('Sort, view only'),
        {
          value: `sort:${c}:asc`,
          label: 'Sort A → Z',
          hint: 'View only: the file keeps its order',
          icon: ArrowDown,
          group: 'tiles',
        },
        {
          value: `sort:${c}:desc`,
          label: 'Sort Z → A',
          hint: 'View only: the file keeps its order',
          icon: ArrowUp,
          group: 'tiles',
        },
        { value: `fit:${c}`, label: 'Auto-fit width' },
      );
      if (sort?.col === c) items.push({ value: 'sort:clear', label: 'Clear sort' });
      if (editable && n < nCols)
        items.push({
          value: `col:del:${sc}`,
          label: n > 1 ? 'Delete columns' : 'Delete column',
          danger: true,
        });
    }
    if (kind !== 'col') {
      const sr =
        box && r >= box.r1 && r <= box.r2 && (kind === 'row' || box.r1 !== box.r2)
          ? rowSpan()
          : ([r, r] as [number, number]);
      const n = sr[1] - sr[0] + 1;
      if (kind === 'cell') items.push({ type: 'separator' });
      items.push(label(n > 1 ? `Rows ${sr[0] + 1}–${sr[1] + 1}` : `Row ${r + 1}`));
      if (editable)
        items.push(
          {
            value: `row:above:${sr}`,
            label: 'Insert row above',
            icon: ArrowUpToLine,
            group: 'tiles',
          },
          {
            value: `row:below:${sr}`,
            label: 'Insert row below',
            icon: ArrowDownToLine,
            group: 'tiles',
          },
        );
      if (editable && n < nRows)
        items.push({
          value: `row:del:${sr}`,
          label: n > 1 ? 'Delete rows' : 'Delete row',
          danger: true,
        });
    }
    return items;
  }
  function onmenu(v: string) {
    const [kind, a, b] = v.split(':');
    const span = (s?: string) => (s ? s.split(',').map(Number) : []) as [number, number];
    if (kind === 'col') {
      if (a === 'del') removeCols(span(b));
      else addCols(a as 'left' | 'right', span(b));
    } else if (kind === 'row') {
      if (a === 'del') removeRows(span(b));
      else addRows(a as 'above' | 'below', span(b));
    } else if (kind === 'sort')
      sort = a === 'clear' ? null : { col: Number(a), dir: b as 'asc' | 'desc' };
    else if (kind === 'fit') autoFit(Number(a));
  }
  function oncontextmenu(e: MouseEvent) {
    const t = e.target as HTMLElement;
    const colEl = t.closest<HTMLElement>('[data-col].col-label, .rgHeaderCell');
    const rowEl = t.closest<HTMLElement>('[data-row]');
    const cellEl = t.closest<HTMLElement>('.rgCell[data-rgcol]');
    if (colEl) {
      const c = Number(colEl.getAttribute('data-col') ?? colEl.getAttribute('data-rgcol'));
      if (Number.isNaN(c)) return;
      ctx.show(e, menuFor('col', c, 0), onmenu);
    } else if (rowEl) {
      const r = Number(rowEl.getAttribute('data-row'));
      ctx.show(e, menuFor('row', 0, r), onmenu);
    } else if (cellEl && sel) {
      const f = box!;
      ctx.show(e, menuFor('cell', f.c1, f.r1), onmenu);
    }
  }
  function onpointerdown(e: PointerEvent) {
    if (e.button !== 0) return;
    const t = e.target as HTMLElement;
    const rowEl = t.closest<HTMLElement>('[data-row]');
    if (rowEl) {
      const r = Number(rowEl.getAttribute('data-row'));
      e.preventDefault();
      void select(r, 0, r, nCols - 1);
    }
  }
  function onclick(e: MouseEvent) {
    const colEl = (e.target as HTMLElement).closest<HTMLElement>('.col-label[data-col]');
    if (colEl) {
      const c = Number(colEl.getAttribute('data-col'));
      void selectVisible(false, 0, shownRows - 1, c, c);
    }
  }
</script>

{#snippet tools(size: 'sm' | 'md', side: 'right' | 'bottom')}
  {#if editable}
    <Tray label="History">
      <Tool
        icon={Undo}
        label="Undo"
        shortcut="mod+z"
        disabled={!past.length}
        onclick={undo}
        {size}
        {side}
      />
      <Tool
        icon={Redo}
        label="Redo"
        shortcut="mod+shift+z"
        disabled={!future.length}
        onclick={redo}
        {size}
        {side}
      />
    </Tray>
  {/if}
  <Tray label="Find">
    <Tool
      icon={Search}
      label="Find"
      shortcut="mod+f"
      pressed={findOpen}
      onclick={() => (findOpen ? closeFind() : openFind())}
      {size}
      {side}
    />
  </Tray>
  {#if editable}
    <Tray label="Rows and columns">
      <Tool
        icon={ArrowDownToLine}
        label="Add row below"
        onclick={() => addRows('below')}
        {size}
        {side}
      />
      <Tool
        icon={ArrowRightToLine}
        label="Add column right"
        onclick={() => addCols('right')}
        {size}
        {side}
      />
      <Tool
        icon={Rows}
        label="Remove row"
        disabled={!box || nRows < 2}
        onclick={() => removeRows()}
        {size}
        {side}
      />
      <Tool
        icon={Columns}
        label="Remove column"
        disabled={!box || nCols < 2}
        onclick={() => removeCols()}
        {size}
        {side}
      />
    </Tray>
  {/if}
{/snippet}

<HeaderTools {tools} />
<ContextMenu bind:this={ctx} />

<div
  class="sheet"
  data-fill-window
  role="group"
  aria-label="Spreadsheet, {nRows} rows by {nCols} columns"
  bind:this={host}
>
  <div class="probe" bind:this={probe} aria-hidden="true"></div>
  {#if findOpen}
    <div class="find" role="search">
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="find-input"
        onkeydown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            stepFind(e.shiftKey ? -1 : 1);
          } else if (e.key === 'Escape') closeFind();
        }}
      >
        <SearchInput bind:value={filter} size="sm" label="Find in sheet" placeholder="Find" />
      </div>
      <span class="count" aria-live="polite">
        {#if !filter}{:else if filtering}{shownRows} of {nRows - 1} rows{:else if found.length}{findAt +
            1} of {found.length}{found.length >= 5000 ? '+' : ''}{:else}No matches{/if}
      </span>
      <IconButton
        icon={ArrowUp}
        label="Previous match"
        size="sm"
        disabled={!found.length}
        onclick={() => stepFind(-1)}
      />
      <IconButton
        icon={ArrowDown}
        label="Next match"
        size="sm"
        disabled={!found.length}
        onclick={() => stepFind(1)}
      />
      <Button
        size="sm"
        variant="ghost"
        aria-pressed={filtering}
        onclick={() => (filtering = !filtering)}>Filter rows</Button
      >
      <Button size="sm" variant="ghost" onclick={closeFind}>Done</Button>
    </div>
  {/if}
  <!-- the grid's own keyboard handling stays; ours (undo, find, clipboard, menus) sits in front of it -->
  <div
    class="grid"
    role="presentation"
    onkeydowncapture={onkeydown}
    oncopycapture={(e) => oncopy(e)}
    oncutcapture={(e) => oncopy(e, true)}
    onpastecapture={onpaste}
    {oncontextmenu}
    onpointerdowncapture={onpointerdown}
    onclickcapture={onclick}
  >
    {#if ready}
      <revo-grid bind:this={gridEl}></revo-grid>
    {:else if failed}
      <p class="note" role="alert">The grid could not be loaded.</p>
    {:else}
      <p class="note"><Spinner label="Loading the grid" /></p>
    {/if}
  </div>
  <div class="status">
    {#if ref}<output class="ref" aria-label="Selected range">{ref}</output>{/if}
    <span class="val" class:hint={!box}>
      {#if box && single}
        {cell(box.r1, box.c1) || 'empty'}
      {:else if box}
        {(box.r2 - box.r1 + 1) * (box.c2 - box.c1 + 1)} cells
      {:else}
        {nRows} rows × {nCols} columns
      {/if}
    </span>
    {#if sort}
      <span class="view">
        Sorted by {colName(sort.col)}
        {sort.dir === 'asc' ? '↑' : '↓'}, view only
      </span>
      {#if editable}<Button size="sm" variant="ghost" onclick={applySort}>Apply sort</Button>{/if}
      <Button size="sm" variant="ghost" onclick={() => (sort = null)}>Clear sort</Button>
    {/if}
  </div>
</div>

<style>
  .sheet {
    display: flex;
    flex-direction: column;
    min-width: 0;
    height: 70dvh; /* outside a window; a window's body overrides it to fill */
    background: var(--color-surface);
  }
  .probe {
    position: absolute;
    height: var(--control-sm);
    visibility: hidden;
    pointer-events: none;
  }
  .grid {
    flex: 1;
    min-height: 0;
    position: relative;
  }
  .note {
    margin: 0;
    padding: var(--space-6);
    color: var(--color-fg-muted);
    font: var(--type-caption);
  }
  .find {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-3);
    border-bottom: 1px solid var(--color-border);
    background: var(--color-bg-subtle);
  }
  .find-input {
    flex: 0 1 16rem;
  }
  .count {
    min-width: 6rem;
    font: var(--type-caption);
    color: var(--color-fg-muted);
    white-space: nowrap;
  }
  /* a slim status line, not a card: the selection's A1 reference and what is in it */
  .status {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--control-sm);
    padding: 0 var(--space-3);
    border-top: 1px solid var(--color-border);
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  .ref {
    font: var(--type-code);
    font-size: inherit;
    color: var(--color-fg);
  }
  .val {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .val.hint {
    color: var(--color-fg-subtle);
  }
  .view {
    color: var(--color-accent-text);
    white-space: nowrap;
  }

  /* RevoGrid in our tokens: it reads these custom properties, and injects its own sheet with our nonce */
  .grid :global(revo-grid) {
    display: block;
    height: 100%;
    color-scheme: inherit;
    --revo-grid-background: var(--color-surface);
    --revo-grid-foreground: var(--color-fg);
    --revo-grid-text: var(--color-fg);
    --revo-grid-font-family: var(--font-sans);
    --revo-grid-font-size: 0.875rem;
    --revo-grid-border: var(--color-border);
    --revo-grid-cell-border: var(--color-border);
    --revo-grid-cell-vertical-border: var(--color-border);
    --revo-grid-header-bg: var(--color-bg-subtle);
    --revo-grid-header-color: var(--color-fg-muted);
    --revo-grid-header-border: var(--color-border);
    --revo-grid-header-font-size: 0.75rem;
    --revo-grid-header-font-weight: 400;
    --revo-grid-header-text-transform: none;
    --revo-grid-header-hover-bg: var(--color-surface-hover);
    --revo-grid-header-focused-bg: var(--color-accent-subtle);
    --revo-grid-header-resize-hover: var(--color-accent);
    --revo-grid-header-height: var(--control-sm);
    --revo-grid-row-headers-bg: var(--color-bg-subtle);
    --revo-grid-row-headers-color: var(--color-fg-subtle);
    --revo-grid-row-hover: transparent;
    --revo-grid-divider: var(--color-border-strong);
    --revo-grid-focused-bg: transparent;
    --revo-grid-selection-bg: color-mix(in oklch, var(--color-accent) 14%, transparent);
    --revo-grid-selection-border: var(--color-accent);
    --revo-grid-temporary-selection-border: var(--color-accent);
    --revo-grid-temporary-range-border: var(--color-accent);
    --revo-grid-primary: var(--color-accent);
    --revo-grid-primary-transparent: color-mix(in oklch, var(--color-accent) 14%, transparent);
    --revo-grid-range-handle-bg: var(--color-accent);
    --revo-grid-autofill-handle-bg: var(--color-accent);
    --revo-grid-autofill-handle-border: var(--color-surface);
    --revo-grid-shadow: none;
    --revo-grid-cell-padding: 0 var(--space-3);
    --revo-grid-header-padding: 0 var(--space-3);
  }
  .grid :global(revo-grid[data-rg-theme-scheme]) {
    color-scheme: inherit; /* our tokens switch with the app, not with the grid's own scheme guess */
  }
  .grid :global(revo-grid .rgCell.num) {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }
  .grid :global(revo-grid .rgCell.found) {
    background: var(--color-accent-subtle);
  }
  /* row 1 is the frozen header row */
  .grid :global(revo-grid revogr-data[type='rowPinStart'] .rgCell:not([role='rowheader'])) {
    font-weight: 500;
    background: var(--color-bg-subtle);
  }
  .grid :global(revo-grid .col-label) {
    width: 100%;
    text-align: center;
  }
  .grid :global(revo-grid textarea:not([tabindex='-1'])) {
    box-sizing: border-box;
    width: 100%;
    min-height: 100%;
    margin: 0;
    padding: var(--space-1) var(--space-3);
    border: 0;
    outline: 2px solid var(--color-accent);
    outline-offset: -2px;
    background: var(--color-surface);
    color: var(--color-fg);
    font: var(--type-ui);
    resize: none;
  }
  .grid :global(revo-grid [tabindex]:focus-visible) {
    outline: 2px solid var(--color-focus);
    outline-offset: -2px;
  }
</style>
