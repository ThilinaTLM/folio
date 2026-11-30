/**
 * Edits on a `CsvTable`, as pure functions that return a new table (rows are shared, only touched rows are copied),
 * so undo and redo are a list of tables. Rows keep their own length: only a write past the end of a row pads it.
 * Every op that rewrites a cell drops that cell's raw text, so changed cells are written the minimal way.
 */
import type { CsvTable } from './csv.ts';

export const widthOf = (t: CsvTable): number => {
  let w = 1;
  for (const r of t.rows) if (r.length > w) w = r.length;
  return w;
};

const sameRaw = (t: CsvTable) => t.raw.length === t.rows.length;
const rawRows = (t: CsvTable) =>
  sameRaw(t) ? t.raw : [...t.raw, ...new Array(t.rows.length - t.raw.length).fill(undefined)];

/** Writes `block` with its top-left corner at (r, c): grows the table when the block runs past the end. */
export function setCells(t: CsvTable, r: number, c: number, block: string[][]): CsvTable {
  if (!block.length) return t;
  const rows = t.rows.slice();
  const raw = rawRows(t).slice();
  const width = widthOf(t);
  let changed = false;
  for (let i = 0; i < block.length; i++) {
    const src = block[i]!;
    const ri = r + i;
    while (rows.length <= ri) {
      rows.push(new Array<string>(Math.max(width, c + src.length)).fill(''));
      raw.push(undefined);
      changed = true;
    }
    const row = rows[ri]!.slice();
    let rw = raw[ri];
    for (let j = 0; j < src.length; j++) {
      const cj = c + j;
      while (row.length < cj) row.push('');
      if (row[cj] !== src[j]) {
        row[cj] = src[j]!;
        if (rw && rw[cj] !== undefined) (rw = rw.slice())[cj] = undefined;
        changed = true;
      }
    }
    rows[ri] = row;
    raw[ri] = rw;
  }
  return changed ? { ...t, rows, raw } : t;
}

export function insertRows(t: CsvTable, at: number, n = 1): CsvTable {
  const width = widthOf(t);
  const rows = t.rows.slice();
  const raw = rawRows(t).slice();
  const blank = () => new Array<string>(width).fill('');
  rows.splice(at, 0, ...Array.from({ length: n }, blank));
  raw.splice(at, 0, ...new Array(n).fill(undefined));
  return { ...t, rows, raw };
}

export function insertCols(t: CsvTable, at: number, n = 1): CsvTable {
  const fill = new Array<string>(n).fill('');
  const rows = t.rows.map((row) => {
    if (row.length < at) return row;
    const next = row.slice();
    next.splice(at, 0, ...fill);
    return next;
  });
  const raw = rawRows(t).map((rw, r) => {
    if (!rw || t.rows[r]!.length < at) return rw;
    const next = rw.slice();
    next.splice(at, 0, ...new Array(n).fill(undefined));
    return next;
  });
  return { ...t, rows, raw };
}

/** Removes rows r1..r2 (inclusive); the last row can't be removed. */
export function deleteRows(t: CsvTable, r1: number, r2: number): CsvTable {
  if (t.rows.length - (r2 - r1 + 1) < 1) return t;
  const rows = t.rows.slice();
  const raw = rawRows(t).slice();
  rows.splice(r1, r2 - r1 + 1);
  raw.splice(r1, r2 - r1 + 1);
  return { ...t, rows, raw };
}

/** Removes columns c1..c2 (inclusive); the last column can't be removed. */
export function deleteCols(t: CsvTable, c1: number, c2: number): CsvTable {
  if (widthOf(t) - (c2 - c1 + 1) < 1) return t;
  const n = c2 - c1 + 1;
  const rows = t.rows.map((row) => {
    if (row.length <= c1) return row;
    const next = row.slice();
    next.splice(c1, n);
    return next;
  });
  const raw = rawRows(t).map((rw, r) => {
    if (!rw || t.rows[r]!.length <= c1) return rw;
    const next = rw.slice();
    next.splice(c1, n);
    return next;
  });
  return { ...t, rows, raw };
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Compares two values the way a spreadsheet user expects: numbers by value, the rest as text, blanks last. */
export function compareCells(a: string, b: string): number {
  if (a === '' || b === '') return a === b ? 0 : a === '' ? 1 : -1;
  const x = Number(a.replace(/,/g, ''));
  const y = Number(b.replace(/,/g, ''));
  if (!Number.isNaN(x) && !Number.isNaN(y)) return x - y;
  return collator.compare(a, b);
}

/** The row order that sorts rows 1.. (row 0 is the header) by column `c`; blank cells stay last either way. */
export function sortOrder(t: CsvTable, c: number, dir: 'asc' | 'desc'): number[] {
  const idx = Array.from({ length: Math.max(0, t.rows.length - 1) }, (_, i) => i + 1);
  const sign = dir === 'asc' ? 1 : -1;
  idx.sort((i, j) => {
    const a = t.rows[i]![c] ?? '';
    const b = t.rows[j]![c] ?? '';
    if (a === '' || b === '') return compareCells(a, b);
    return sign * compareCells(a, b) || i - j;
  });
  return [0, ...idx];
}

/** Writes the rows in `order` (the "Apply sort" edit). */
export function reorderRows(t: CsvTable, order: number[]): CsvTable {
  const raw = rawRows(t);
  return { ...t, rows: order.map((i) => t.rows[i]!), raw: order.map((i) => raw[i]) };
}

/** Blanks a range; cells past the end of a short row stay absent. */
export function clearCells(t: CsvTable, r1: number, c1: number, r2: number, c2: number): CsvTable {
  let out = t;
  for (let r = r1; r <= Math.min(r2, t.rows.length - 1); r++) {
    const len = Math.min(c2 + 1, t.rows[r]!.length) - c1;
    if (len > 0) out = setCells(out, r, c1, [new Array<string>(len).fill('')]);
  }
  return out;
}

/** Tab-separated text of a range, the way spreadsheets copy it: fields with tab, quote or line break are quoted. */
export function rangeToTsv(t: CsvTable, r1: number, c1: number, r2: number, c2: number): string {
  const lines: string[] = [];
  for (let r = r1; r <= r2; r++) {
    const row = t.rows[r] ?? [];
    const cells: string[] = [];
    for (let c = c1; c <= c2; c++) {
      const v = row[c] ?? '';
      cells.push(/[\t"\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
    }
    lines.push(cells.join('\t'));
  }
  return lines.join('\n');
}

/** Parses pasted text (tab-separated, quotes for multi-line cells) into a block. A final line break is ignored. */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    let v = '';
    if (text[i] === '"') {
      i++;
      for (;;) {
        const k = text.indexOf('"', i);
        if (k < 0) {
          v += text.slice(i);
          i = n;
          break;
        }
        v += text.slice(i, k);
        if (text[k + 1] === '"') {
          v += '"';
          i = k + 2;
        } else {
          i = k + 1;
          break;
        }
      }
    } else {
      const s = i;
      while (i < n && text[i] !== '\t' && text[i] !== '\n' && text[i] !== '\r') i++;
      v = text.slice(s, i);
    }
    row.push(v);
    if (text[i] === '\t') {
      i++;
      if (i >= n) row.push('');
      continue;
    }
    if (text[i] === '\r') i++;
    if (text[i] === '\n') i++;
    rows.push(row);
    row = [];
    if (i >= n) return rows;
  }
  if (row.length) rows.push(row);
  return rows;
}

export interface SortSpec {
  col: number;
  dir: 'asc' | 'desc';
}

/**
 * The rows to show, as indexes into `t.rows` (row 0, the header, is always shown first and not listed).
 * `null` = no view: every row in file order. A filter keeps rows where any cell contains the text.
 */
export function buildView(t: CsvTable, sort: SortSpec | null, filter: string): number[] | null {
  if (!sort && !filter) return null;
  let idx: number[];
  if (sort) idx = sortOrder(t, sort.col, sort.dir).slice(1);
  else idx = Array.from({ length: Math.max(0, t.rows.length - 1) }, (_, i) => i + 1);
  if (filter) {
    const needle = filter.toLowerCase();
    idx = idx.filter((i) => t.rows[i]!.some((v) => v.toLowerCase().includes(needle)));
  }
  return idx;
}

/** Cells containing `text` (case-insensitive) in reading order, as [row, col] pairs. */
export function findCells(t: CsvTable, text: string, limit = 5000): [number, number][] {
  const out: [number, number][] = [];
  if (!text) return out;
  const needle = text.toLowerCase();
  for (let r = 0; r < t.rows.length && out.length < limit; r++) {
    const row = t.rows[r]!;
    for (let c = 0; c < row.length && out.length < limit; c++)
      if (row[c]!.toLowerCase().includes(needle)) out.push([r, c]);
  }
  return out;
}
