/** RFC 4180 CSV through papaparse: quoted commas, quotes and newlines round-trip. */
import Papa from 'papaparse';

export function parseCsv(text: string): string[][] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // a UTF-8 BOM is not data
  const { data } = Papa.parse<string[]>(clean, {
    delimiter: ',',
    quoteChar: '"',
    skipEmptyLines: false,
  });
  // A final newline ends the last record; it does not start an empty one.
  if (
    data.length &&
    data[data.length - 1].length === 1 &&
    data[data.length - 1][0] === '' &&
    /\r?\n$/.test(clean)
  )
    data.pop();
  return data.length === 1 && data[0].length === 1 && data[0][0] === '' ? [] : data;
}

export function toCsv(rows: string[][]): string {
  if (!rows.length) return '';
  return (
    Papa.unparse(rows, { delimiter: ',', quoteChar: '"', newline: '\n', skipEmptyLines: false }) +
    '\n'
  );
}
