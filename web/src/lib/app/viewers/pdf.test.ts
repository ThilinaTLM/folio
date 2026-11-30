import { describe, expect, it } from 'vitest';
import { isSafeLink, pageFromInput } from './pdf.ts';

describe('isSafeLink', () => {
  it('allows http, https and mailto', () => {
    for (const u of ['http://a.test/x', 'https://a.test', 'mailto:a@b.test', ' HTTPS://A.test '])
      expect(isSafeLink(u), u).toBe(true);
  });
  it('refuses everything else', () => {
    for (const u of [
      'javascript:alert(1)',
      ' javascript:alert(1)',
      'data:text/html,x',
      'file:///etc/passwd',
      'ftp://a.test',
      'tel:123',
      '//a.test',
      '',
      'not a url',
    ])
      expect(isSafeLink(u), u).toBe(false);
  });
});

describe('pageFromInput', () => {
  it('clamps to the page range', () => {
    expect(pageFromInput('3', 10)).toBe(3);
    expect(pageFromInput(' 99 ', 10)).toBe(10);
    expect(pageFromInput('0', 10)).toBe(1);
  });
  it('ignores non-numbers', () => {
    expect(pageFromInput('', 10)).toBeUndefined();
    expect(pageFromInput('x', 10)).toBeUndefined();
    expect(pageFromInput('1e3', 10)).toBeUndefined();
  });
});
