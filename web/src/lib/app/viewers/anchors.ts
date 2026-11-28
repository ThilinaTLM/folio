/** Selections and comment anchors for the file page: line ranges (text) and A1 cell ranges (sheets). */
import type { Comment, CommentAnchor } from '#lib/mock/index.ts';

export type LineSel = { type: 'lines'; start: number; end: number; quote?: string };
export type CellSel = { type: 'cells'; range: string };
export type Sel = LineSel | CellSel;

/** 0 -> A, 25 -> Z, 26 -> AA. */
export function colName(i: number): string {
  let n = i;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

export function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export interface Box {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

/** `B3` or `B3:C5` -> zero-based box, or null. */
export function parseRange(ref: string): Box | null {
  const m = /^([A-Za-z]+)(\d+)(?::([A-Za-z]+)(\d+))?$/.exec(ref.trim());
  if (!m) return null;
  const a = { r: Number(m[2]) - 1, c: colIndex(m[1]) };
  const b = m[3] ? { r: Number(m[4]) - 1, c: colIndex(m[3]) } : a;
  return { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
}

export function rangeRef(b: Box): string {
  const a = colName(b.c1) + (b.r1 + 1);
  return b.r1 === b.r2 && b.c1 === b.c2 ? a : `${a}:${colName(b.c2)}${b.r2 + 1}`;
}

export function inBox(b: Box, r: number, c: number): boolean {
  return r >= b.r1 && r <= b.r2 && c >= b.c1 && c <= b.c2;
}

export function anchorLabel(a: CommentAnchor | Sel | undefined | null): string {
  if (!a) return 'General';
  if (a.type === 'lines') return a.start === a.end ? `Line ${a.start}` : `Lines ${a.start}–${a.end}`;
  if (a.type === 'cells') return a.range;
  return `Element ${a.id}`;
}

export type AnchorStatus = 'current' | 'older' | 'outdated';

export interface ResolvedAnchor {
  anchor?: CommentAnchor;
  /** current: made on this version. older: made on an earlier version but still found. outdated: cannot be located. */
  status: AnchorStatus;
}

/**
 * Anchors are not moved when a file changes (data-model.md). When the comment's version differs from the
 * current one, line anchors are re-anchored by searching for their quote; cell anchors stay unless they
 * fall outside the sheet.
 */
export function resolveAnchor(c: Comment, text: string | undefined, version: number, sheetSize?: { rows: number; cols: number }): ResolvedAnchor {
  const a = c.anchor;
  if (!a) return { status: 'current' };
  const same = c.fileVersion === version;
  if (a.type === 'lines' && text !== undefined) {
    const lines = text.split('\n');
    const first = a.quote?.split('\n')[0].trim();
    // Still where it was? Then nothing to do.
    if (!first || lines[a.start - 1]?.includes(first)) return { anchor: a, status: same ? 'current' : first ? 'older' : 'outdated' };
    const at = lines.findIndex((l) => l.includes(first));
    if (at < 0) return { anchor: a, status: same ? 'current' : 'outdated' };
    return { anchor: { ...a, start: at + 1, end: at + 1 + (a.end - a.start) }, status: same ? 'current' : 'older' };
  }
  if (same) return { anchor: a, status: 'current' };
  if (a.type === 'cells' && sheetSize) {
    const box = parseRange(a.range);
    if (!box || box.r2 >= sheetSize.rows || box.c2 >= sheetSize.cols) return { anchor: a, status: 'outdated' };
  }
  return { anchor: a, status: 'older' };
}
