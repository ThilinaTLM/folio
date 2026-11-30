import { describe, expect, it } from 'vitest';
import { detectDelimiter, formatTable, parseCsv, parseTable, toCsv } from './csv.ts';
import {
  buildView,
  clearCells,
  findCells,
  deleteCols,
  deleteRows,
  insertCols,
  insertRows,
  parseTsv,
  rangeToTsv,
  reorderRows,
  setCells,
  sortOrder,
} from './sheet-model.ts';

const roundTrip = (s: string) => formatTable(parseTable(s));

describe('parse', () => {
  it('reads quoted commas, quotes and newlines', () => {
    expect(parseCsv('a,"b,c","d ""e""","f\ng"\n')).toEqual([['a', 'b,c', 'd "e"', 'f\ng']]);
  });
  it('a final newline ends the last record, it does not start one', () => {
    expect(parseCsv('a,b\n1,2\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseCsv('a,b\n1,2')).toHaveLength(2);
    expect(parseCsv('a\n\n')).toEqual([['a'], ['']]);
  });
  it('empty text has no rows', () => {
    expect(parseCsv('')).toEqual([]);
  });
  it('keeps a trailing delimiter as an empty field', () => {
    expect(parseCsv('a,\n')).toEqual([['a', '']]);
    expect(parseCsv('a,')).toEqual([['a', '']]);
  });
  it('drops a BOM from the data', () => {
    expect(parseCsv('\ufeffa,b\n')[0]).toEqual(['a', 'b']);
  });
});

describe('delimiter', () => {
  it('detects , ; and tab', () => {
    expect(detectDelimiter('a,b,c\n1,2,3\n')).toBe(',');
    expect(detectDelimiter('a;b;c\n1;2;3\n')).toBe(';');
    expect(detectDelimiter('a\tb\tc\n1\t2\t3\n')).toBe('\t');
  });
  it('prefers the delimiter that gives consistent columns', () => {
    expect(detectDelimiter('name;note\nx;"a, b, c"\ny;"d, e"\n')).toBe(';');
    expect(detectDelimiter('a\tb\nx, y\tz, w\n')).toBe('\t');
  });
  it('defaults to comma for one column or nothing', () => {
    expect(detectDelimiter('')).toBe(',');
    expect(detectDelimiter('a\nb\nc\n')).toBe(',');
  });
  it('splits ; and tab files into columns', () => {
    expect(parseCsv('a;b\n1;2\n')[1]).toEqual(['1', '2']);
    expect(parseCsv('a\tb\n1\t2\n')[1]).toEqual(['1', '2']);
  });
});

describe('round trip (no edit, same bytes)', () => {
  const cases: Record<string, string> = {
    plain: 'a,b,c\n1,2,3\n',
    'no final newline': 'a,b\n1,2',
    crlf: 'a,b\r\n1,2\r\n',
    'crlf no final': 'a,b\r\n1,2',
    bom: '\ufeffa,b\n1,2\n',
    'bom + crlf': '\ufeffa,b\r\n1,2\r\n',
    semicolon: 'a;b;c\n1;"x;y";3\n',
    tab: 'a\tb\n1\t"x\ty"\n',
    'quoted multi-line': 'a,b\n"line 1\nline 2",x\n',
    'embedded crlf in quotes': 'a,b\r\n"l1\r\nl2",x\r\n',
    'needless quotes': '"a","b"\n"1",2\n',
    'empty quoted': 'a,"",c\n',
    'edge spaces': 'a, b ,c\n',
    'escaped quotes': 'q\n"say ""hi"""\n',
    'ragged rows': 'a,b,c\n1\n1,2,3,4\n',
    'blank lines': 'a\n\nb\n\n',
    'trailing delimiter': 'a,b,\n1,2,\n',
    'one empty row': '\n',
    empty: '',
  };
  for (const [name, text] of Object.entries(cases))
    it(name, () => expect(roundTrip(text)).toBe(text));

  it('toCsv writes a final newline and \\n', () => {
    expect(
      toCsv([
        ['a', 'b c'],
        ['"q"', 'x,y'],
      ]),
    ).toBe('a,b c\n"""q""","x,y"\n');
  });
});

describe('one-cell edit is a one-cell diff', () => {
  const text = '\ufeff"id";name;note\r\n1;"A";"x;y"\r\n2;B; pad \r\n';
  const diff = (a: string, b: string) => {
    const x = a.split('\r\n');
    const y = b.split('\r\n');
    expect(y).toHaveLength(x.length);
    return x.flatMap((l, i) => (l === y[i] ? [] : [[l, y[i]]]));
  };
  it('edits one cell', () => {
    const t = parseTable(text);
    const next = formatTable(setCells(t, 2, 1, [['Bee']]));
    expect(diff(text, next)).toEqual([['2;B; pad ', '2;Bee; pad ']]);
  });
  it('keeps the original quoting of untouched cells in the edited row', () => {
    const t = parseTable(text);
    const next = formatTable(setCells(t, 1, 0, [['9']]));
    expect(next).toBe('\ufeff"id";name;note\r\n9;"A";"x;y"\r\n2;B; pad \r\n');
  });
  it('quotes a changed cell the minimal way', () => {
    const t = parseTable(text);
    const next = formatTable(setCells(t, 1, 1, [['a;b']]));
    expect(next).toContain('1;"a;b";"x;y"');
    expect(formatTable(setCells(t, 1, 1, [['plain']]))).toContain('1;plain;"x;y"');
  });
  it('writing the same value is no change', () => {
    const t = parseTable(text);
    expect(setCells(t, 1, 1, [['A']])).toBe(t);
  });
});

describe('structure edits', () => {
  const t = parseTable('a,b\n1,2\n3,4\n');
  it('inserts rows and columns', () => {
    expect(formatTable(insertRows(t, 1))).toBe('a,b\n,\n1,2\n3,4\n');
    expect(formatTable(insertRows(t, 3))).toBe('a,b\n1,2\n3,4\n,\n');
    expect(formatTable(insertCols(t, 0))).toBe(',a,b\n,1,2\n,3,4\n');
    expect(formatTable(insertCols(t, 2))).toBe('a,b,\n1,2,\n3,4,\n');
  });
  it('deletes rows and columns but never the last', () => {
    expect(formatTable(deleteRows(t, 1, 1))).toBe('a,b\n3,4\n');
    expect(formatTable(deleteCols(t, 0, 0))).toBe('b\n2\n4\n');
    expect(deleteRows(t, 0, 2)).toBe(t);
    expect(deleteCols(t, 0, 1)).toBe(t);
  });
  it('keeps raw quoting aligned through inserts and deletes', () => {
    const q = parseTable('"a","b"\n1,2\n');
    expect(formatTable(insertCols(q, 0))).toBe(',"a","b"\n,1,2\n');
    expect(formatTable(deleteCols(q, 0, 0))).toBe('"b"\n2\n');
    expect(formatTable(insertRows(q, 0))).toBe(',\n"a","b"\n1,2\n');
  });
  it('writing past the end grows the table', () => {
    expect(formatTable(setCells(t, 3, 1, [['x', 'y']]))).toBe('a,b\n1,2\n3,4\n,x,y\n');
  });
  it('clears a range', () => {
    expect(formatTable(clearCells(t, 1, 0, 2, 0))).toBe('a,b\n,2\n,4\n');
  });
});

describe('sort', () => {
  const t = parseTable('n,v\nb,10\na,9\nc,\nd,100\n');
  it('sorts numbers by value, blanks last, header fixed', () => {
    expect(sortOrder(t, 1, 'asc')).toEqual([0, 2, 1, 4, 3]);
    expect(sortOrder(t, 1, 'desc')).toEqual([0, 4, 1, 2, 3]);
  });
  it('applying the sort reorders rows', () => {
    expect(formatTable(reorderRows(t, sortOrder(t, 0, 'desc')))).toBe(
      'n,v\nd,100\nc,\nb,10\na,9\n',
    );
  });
});

describe('clipboard text', () => {
  it('parses spreadsheet TSV with quoted multi-line cells', () => {
    expect(parseTsv('a\tb\n"x\ny"\t"q ""z"""\n')).toEqual([
      ['a', 'b'],
      ['x\ny', 'q "z"'],
    ]);
    expect(parseTsv('a\r\nb')).toEqual([['a'], ['b']]);
    expect(parseTsv('a\t\n')).toEqual([['a', '']]);
  });
  it('copies a range as TSV, quoting what needs it', () => {
    const t = parseTable('a,b\n"x\ny",z\n');
    expect(rangeToTsv(t, 0, 0, 1, 1)).toBe('a\tb\n"x\ny"\tz');
    expect(parseTsv(rangeToTsv(t, 0, 0, 1, 1))).toEqual(t.rows);
  });
});

describe('views', () => {
  const t = parseTable('n,v\nb,10\na,9\nc,\nd,100\n');
  it('no sort and no filter is no view', () => {
    expect(buildView(t, null, '')).toBeNull();
  });
  it('sorts without touching the table', () => {
    const before = formatTable(t);
    expect(buildView(t, { col: 1, dir: 'desc' }, '')).toEqual([4, 1, 2, 3]);
    expect(formatTable(t)).toBe(before);
  });
  it('filters by any cell, case-insensitive, and keeps file order', () => {
    expect(buildView(t, null, 'A')).toEqual([2]);
    expect(buildView(t, null, '10')).toEqual([1, 4]);
  });
  it('filters then sorts', () => {
    expect(buildView(t, { col: 1, dir: 'asc' }, '10')).toEqual([1, 4]);
  });
  it('finds cells in reading order', () => {
    expect(findCells(t, 'a')).toEqual([[2, 0]]);
    expect(findCells(t, '1')).toEqual([
      [1, 1],
      [4, 1],
    ]);
    expect(findCells(t, '')).toEqual([]);
  });
});

describe('undo: tables are values', () => {
  it('an edit leaves the previous table intact', () => {
    const a = parseTable('a,b\n1,2\n');
    const b = setCells(a, 1, 0, [['9']]);
    expect(formatTable(a)).toBe('a,b\n1,2\n');
    expect(formatTable(b)).toBe('a,b\n9,2\n');
    expect(a.rows[0]).toBe(b.rows[0]); // untouched rows are shared
  });
});

it('a forced tab delimiter wins over detection (a one-column .tsv with commas)', () => {
  const text = 'a,b\nc,d\n';
  const t = parseTable(text, '\t');
  expect(t.rows).toEqual([['a,b'], ['c,d']]);
  expect(formatTable(t)).toBe(text);
});
