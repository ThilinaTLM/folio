/** A1 helpers for the sheet viewer: column letters, boxes and range refs. */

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

/** A zero-based, inclusive cell range. */
export interface Box {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

/** `B3` or `B3:C5`. */
export function rangeRef(b: Box): string {
  const a = colName(b.c1) + (b.r1 + 1);
  return b.r1 === b.r2 && b.c1 === b.c2 ? a : `${a}:${colName(b.c2)}${b.r2 + 1}`;
}

export function inBox(b: Box, r: number, c: number): boolean {
  return r >= b.r1 && r <= b.r2 && c >= b.c1 && c <= b.c2;
}
