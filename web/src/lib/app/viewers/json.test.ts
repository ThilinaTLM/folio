import { describe, expect, it } from 'vitest';
import { errorOffset, formatJson, jsonProblem } from './json.ts';

describe('formatJson', () => {
  it('indents without touching literals', () => {
    const src = '{"a":[1,2.0,12345678901234567890],"b":{},"c":[],"d":"x, {y}\\"","e":null}';
    const out = formatJson(src);
    expect(out).toBe(
      '{\n  "a": [\n    1,\n    2.0,\n    12345678901234567890\n  ],\n  "b": {},\n  "c": [],\n  "d": "x, {y}\\"",\n  "e": null\n}',
    );
    expect(JSON.parse(out)).toEqual(JSON.parse(src));
  });
  it('keeps scalars and empty containers', () => {
    expect(formatJson(' 3 ')).toBe('3');
    expect(formatJson('{ }')).toBe('{}');
  });
});

describe('jsonProblem', () => {
  it('is null for valid JSON', () => expect(jsonProblem('{"a":1}')).toBeNull());
  it('points at a line', () => {
    const p = jsonProblem('{\n  "a": 1,\n  "b": ,\n}');
    expect(p?.message).toBeTruthy();
    expect(p?.line).toBe(3);
  });
  it('points at the end for a truncated document', () => {
    expect(jsonProblem('{\n"a": [1,\n')?.line).toBeGreaterThanOrEqual(2);
  });
});

describe('errorOffset', () => {
  const cases = [
    '{"a":1}',
    '[1,2,{"b":[true,false,null]}]',
    '"x\\u00e9\\n"',
    '-0.5e+3',
    '{"a":}',
    '[1,]',
    '{"a" 1}',
    "{'a':1}",
    '[1 2]',
    '"\\x"',
    '01',
    '',
    '{"a":1} x',
    'nul',
    '[',
    '{"a":"\n"}',
  ];
  it('agrees with JSON.parse on validity', () => {
    for (const c of cases) {
      let valid = true;
      try {
        JSON.parse(c);
      } catch {
        valid = false;
      }
      expect([c, errorOffset(c) === null]).toEqual([c, valid]);
    }
  });
});
