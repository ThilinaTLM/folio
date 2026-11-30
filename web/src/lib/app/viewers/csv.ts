/**
 * Delimited text (RFC 4180) for the sheet viewer, with a faithful round trip.
 *
 * `parseTable` keeps what is needed to write the file back as it was: the delimiter (`,` `;` tab), the line ending,
 * a BOM, whether the last record ends with a newline, and the raw text of every field whose quoting is not what we
 * would write ("a" where a is enough, a stray space). `formatTable` writes unchanged fields from that raw text and
 * quotes changed ones the minimal way, so an unedited table gives back identical bytes and one edited cell changes
 * exactly that cell. Rows keep their own length (a short row stays short).
 */

export type Delimiter = ',' | ';' | '\t';
export const DELIMITERS: readonly Delimiter[] = [',', ';', '\t'];

export interface CsvFormat {
  delimiter: Delimiter;
  eol: '\n' | '\r\n';
  bom: boolean;
  /** The last record ends with a line break. */
  finalEol: boolean;
}

export interface CsvTable {
  rows: string[][];
  /** Parallel to `rows`: raw field text where it differs from what `quoteField` writes. Sparse. */
  raw: ((string | undefined)[] | undefined)[];
  format: CsvFormat;
}

export const DEFAULT_FORMAT: CsvFormat = { delimiter: ',', eol: '\n', bom: false, finalEol: true };

/** A field as we write it: quoted when it holds the delimiter, a quote, a line break or edge spaces. */
export function quoteField(v: string, delimiter: string): string {
  if (
    v.includes(delimiter) ||
    v.includes('"') ||
    v.includes('\n') ||
    v.includes('\r') ||
    v.charCodeAt(0) === 32 ||
    v.charCodeAt(v.length - 1) === 32
  )
    return '"' + v.replace(/"/g, '""') + '"';
  return v;
}

interface Scan {
  rows: string[][];
  raw: ((string | undefined)[] | undefined)[];
  eol: '\n' | '\r\n' | null;
  finalEol: boolean;
}

/** Splits `text` into records and fields. Quoted fields may hold the delimiter, quotes ("") and line breaks. */
function scan(text: string, d: string, limitRows = Infinity): Scan {
  const n = text.length;
  const rows: string[][] = [];
  const raw: Scan['raw'] = [];
  let eol: Scan['eol'] = null;
  let finalEol = false;
  let i = 0;
  if (n === 0) return { rows, raw, eol, finalEol: true };
  const dc = d.charCodeAt(0);
  while (i < n && rows.length < limitRows) {
    const row: string[] = [];
    let rawRow: (string | undefined)[] | undefined;
    for (;;) {
      const start = i;
      let value: string;
      if (text.charCodeAt(i) === 34) {
        let j = i + 1;
        let out = '';
        for (;;) {
          const k = text.indexOf('"', j);
          if (k < 0) {
            out += text.slice(j); // unterminated: the rest of the file is this field
            i = n;
            break;
          }
          if (text.charCodeAt(k + 1) === 34) {
            out += text.slice(j, k + 1);
            j = k + 2;
            continue;
          }
          out += text.slice(j, k);
          i = k + 1;
          break;
        }
        // junk after a closing quote (a"b): keep it as part of the field, so nothing is lost
        while (i < n) {
          const c = text.charCodeAt(i);
          if (c === dc || c === 10 || c === 13) break;
          out += text[i++];
        }
        value = out;
      } else {
        while (i < n) {
          const c = text.charCodeAt(i);
          if (c === dc || c === 10 || c === 13) break;
          i++;
        }
        value = text.slice(start, i);
      }
      const fieldRaw = text.slice(start, i);
      if (fieldRaw !== quoteField(value, d)) (rawRow ??= [])[row.length] = fieldRaw;
      row.push(value);
      if (i < n && text.charCodeAt(i) === dc) {
        i++;
        if (i >= n) {
          row.push(''); // a trailing delimiter ends with an empty field
          break;
        }
        continue;
      }
      break;
    }
    rows.push(row);
    raw.push(rawRow);
    if (i < n) {
      const c = text.charCodeAt(i);
      const crlf = c === 13 && text.charCodeAt(i + 1) === 10;
      eol ??= crlf ? '\r\n' : '\n';
      i += crlf ? 2 : 1;
      if (i >= n) finalEol = true;
    }
  }
  return { rows, raw, eol, finalEol };
}

/** `,` `;` or tab, whichever splits the first records into the most consistent columns. Ties go to `,`. */
export function detectDelimiter(text: string): Delimiter {
  const cut = text.length > 65536;
  const sample = cut ? text.slice(0, 65536) : text;
  let best: Delimiter = ',';
  let bestScore = 0;
  for (const d of DELIMITERS) {
    const { rows } = scan(sample, d, 40);
    if (cut && rows.length > 1 && rows.length < 40) rows.pop(); // the cut-off last record is partial
    const counts = new Map<number, number>();
    for (const r of rows) counts.set(r.length, (counts.get(r.length) ?? 0) + 1);
    let mode = 1;
    let freq = 0;
    for (const [len, f] of counts)
      if (f > freq || (f === freq && len > mode)) ((mode = len), (freq = f));
    if (mode < 2) continue;
    const score = (freq / rows.length) * (mode - 1) + (freq === rows.length ? 0.5 : 0);
    if (score > bestScore) ((best = d), (bestScore = score));
  }
  return best;
}

/** `delimiter` forces one (a `.tsv` is tab-separated whatever its content looks like); else it is detected. */
export function parseTable(text: string, delimiter?: Delimiter): CsvTable {
  const bom = text.charCodeAt(0) === 0xfeff;
  const clean = bom ? text.slice(1) : text;
  delimiter ??= detectDelimiter(clean);
  const s = scan(clean, delimiter);
  return {
    rows: s.rows,
    raw: s.raw,
    format: { delimiter, eol: s.eol ?? '\n', bom, finalEol: s.finalEol },
  };
}

export function formatTable(t: CsvTable): string {
  const { delimiter: d, eol, bom, finalEol } = t.format;
  if (!t.rows.length) return bom ? '\ufeff' : '';
  const lines = new Array<string>(t.rows.length);
  for (let r = 0; r < t.rows.length; r++) {
    const row = t.rows[r]!;
    const rw = t.raw[r];
    let line = '';
    for (let c = 0; c < row.length; c++) {
      if (c) line += d;
      line += rw?.[c] ?? quoteField(row[c]!, d);
    }
    lines[r] = line;
  }
  return (bom ? '\ufeff' : '') + lines.join(eol) + (finalEol ? eol : '');
}

/** The rows of `text`, for callers that only need values. */
export function parseCsv(text: string): string[][] {
  return parseTable(text).rows;
}

/** Rows as comma-separated text with `\n` line endings and a final newline (the format of a new file). */
export function toCsv(rows: string[][]): string {
  return rows.length ? formatTable({ rows, raw: [], format: DEFAULT_FORMAT }) : '';
}
