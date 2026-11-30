/**
 * Formatting actions as plain text edits, so they can be tested without an editor: the formatting tray and the
 * keyboard shortcuts of the Markdown editor both turn a selection into `changes` (and, when the new selection is
 * not simply the old one moved, `selection`, in coordinates after the changes).
 */

export interface TextEdit {
  from: number;
  to: number;
  insert: string;
}
export interface FormatResult {
  changes: TextEdit[];
  selection?: { anchor: number; head: number };
}
export type FormatAction = 'bold' | 'italic' | 'code' | 'link' | 'heading' | 'bullets';

const MARKS = { bold: '**', italic: '*', code: '`' } as const;

/** How many times `ch` repeats going outwards from `at` (backwards when `dir` is -1). */
function run(doc: string, at: number, dir: 1 | -1, ch: string): number {
  let n = 0;
  for (let i = dir === 1 ? at : at - 1; i >= 0 && i < doc.length && doc[i] === ch; i += dir) n++;
  return n;
}

/** Wraps the selection in `m`; a second press unwraps (marks around the selection, or inside it). */
function toggleWrap(doc: string, from: number, to: number, m: string): FormatResult {
  // Marks go around the words, not around the spaces that surround a selection.
  let a = from;
  let b = to;
  while (a < b && /\s/.test(doc[a]!)) a++;
  while (b > a && /\s/.test(doc[b - 1]!)) b--;
  if (a === b) {
    a = from;
    b = to;
  }
  const n = m.length;
  const ch = m[0]!;
  const before = run(doc, a, -1, ch);
  const after = run(doc, b, 1, ch);
  // `*x*` is italic but `**x**` is not: a single mark needs an odd run on both sides; `**` needs at least two.
  const around = n === 1 ? before % 2 === 1 && after % 2 === 1 : before >= n && after >= n;
  if (around) {
    return {
      changes: [
        { from: a - n, to: a, insert: '' },
        { from: b, to: b + n, insert: '' },
      ],
      selection: { anchor: a - n, head: b - n },
    };
  }
  const text = doc.slice(a, b);
  if (n === 1 ? false : text.length >= 2 * n && text.startsWith(m) && text.endsWith(m)) {
    return {
      changes: [{ from: a, to: b, insert: text.slice(n, -n) }],
      selection: { anchor: a, head: b - 2 * n },
    };
  }
  return {
    changes: [
      { from: a, to: a, insert: m },
      { from: b, to: b, insert: m },
    ],
    selection: a === b ? { anchor: a + n, head: a + n } : { anchor: a + n, head: b + n },
  };
}

function lineStarts(doc: string, from: number, to: number): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start = doc.lastIndexOf('\n', from - 1) + 1;
  for (;;) {
    let end = doc.indexOf('\n', start);
    if (end === -1) end = doc.length;
    out.push({ start, end: doc[end - 1] === '\r' ? end - 1 : end });
    if (end >= to || end >= doc.length) break;
    start = end + 1;
    // a selection ending at the start of a line does not include that line
    if (start > to) break;
  }
  return out;
}

/** Cycles the heading level of the selected lines: none, #, ##, ###, none. */
function cycleHeading(doc: string, from: number, to: number): FormatResult {
  const lines = lineStarts(
    doc,
    from,
    Math.max(from, to - (to > from && doc[to - 1] === '\n' ? 1 : 0)),
  );
  const first = doc.slice(lines[0]!.start, lines[0]!.end);
  const cur = /^(#{1,6})(?:[ \t]|$)/.exec(first)?.[1]?.length ?? 0;
  const next = cur === 0 ? 1 : cur >= 3 ? 0 : cur + 1;
  return {
    changes: lines.map(({ start, end }) => {
      const text = doc.slice(start, end);
      const old = /^#{1,6}(?:[ \t]+|$)/.exec(text)?.[0] ?? '';
      return { from: start, to: start + old.length, insert: next ? '#'.repeat(next) + ' ' : '' };
    }),
  };
}

/** Adds `- ` to the selected lines, or removes it when they all have it. Blank lines are left alone. */
function toggleBullets(doc: string, from: number, to: number): FormatResult {
  const lines = lineStarts(
    doc,
    from,
    Math.max(from, to - (to > from && doc[to - 1] === '\n' ? 1 : 0)),
  )
    .map((l) => ({ ...l, text: doc.slice(l.start, l.end) }))
    .filter((l) => l.text.trim());
  if (!lines.length) return { changes: [{ from, to, insert: '- ' }] };
  const bullet = /^(\s*)[-*+][ \t]+(?!\[[ xX]\])/;
  const all = lines.every((l) => bullet.test(l.text));
  return {
    changes: lines.map((l) => {
      const indent = /^\s*/.exec(l.text)![0].length;
      if (all) {
        const m = bullet.exec(l.text)!;
        return { from: l.start + m[1]!.length, to: l.start + m[0].length, insert: '' };
      }
      return { from: l.start + indent, to: l.start + indent, insert: '- ' };
    }),
  };
}

function link(doc: string, from: number, to: number): FormatResult {
  const sel = doc.slice(from, to);
  if (/^(https?:\/\/|mailto:)\S+$/.test(sel)) {
    return {
      changes: [
        { from, to: from, insert: '[](' },
        { from: to, to, insert: ')' },
      ],
      selection: { anchor: from + 1, head: from + 1 },
    };
  }
  return {
    changes: [{ from, to, insert: `[${sel}](url)` }],
    selection: sel
      ? { anchor: from + sel.length + 3, head: from + sel.length + 6 }
      : { anchor: from + 1, head: from + 1 },
  };
}

export function applyFormat(
  doc: string,
  from: number,
  to: number,
  action: FormatAction,
): FormatResult {
  if (from > to) [from, to] = [to, from];
  switch (action) {
    case 'bold':
    case 'italic':
    case 'code':
      return toggleWrap(doc, from, to, MARKS[action]);
    case 'heading':
      return cycleHeading(doc, from, to);
    case 'bullets':
      return toggleBullets(doc, from, to);
    case 'link':
      return link(doc, from, to);
  }
}

/** Applies `changes` (non-overlapping, in any order) to `doc`. */
export function applyEdits(doc: string, changes: TextEdit[]): string {
  let out = doc;
  for (const c of [...changes].sort((a, b) => b.from - a.from || b.to - a.to)) {
    out = out.slice(0, c.from) + c.insert + out.slice(c.to);
  }
  return out;
}

/** Words in a Markdown document, for the status line. */
export function wordCount(text: string): number {
  return text.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu)?.length ?? 0;
}
