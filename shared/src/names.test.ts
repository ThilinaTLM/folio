import { describe, expect, it } from 'vitest';
import { NameSchema, nameProblem, splitName, uniqueName } from './names.ts';
import { joinPath, normalizePath, splitParent, splitPath } from './paths.ts';

describe('names', () => {
  it('validates', () => {
    expect(nameProblem('report.md')).toBeNull();
    expect(nameProblem('')).not.toBeNull();
    expect(nameProblem(' a')).not.toBeNull();
    expect(nameProblem('a/b')).not.toBeNull();
    expect(nameProblem('.')).not.toBeNull();
    expect(nameProblem('..')).not.toBeNull();
    expect(nameProblem('a\u0000b')).not.toBeNull();
    expect(nameProblem('a\nb')).not.toBeNull();
    expect(nameProblem('x'.repeat(255))).toBeNull();
    expect(nameProblem('x'.repeat(256))).not.toBeNull();
  });
  it('schema trims', () => {
    expect(NameSchema.parse('  hi  ')).toBe('hi');
    expect(NameSchema.safeParse('  ').success).toBe(false);
  });
  it('splitName', () => {
    expect(splitName('a.b.md')).toEqual({ stem: 'a.b', ext: '.md' });
    expect(splitName('.env')).toEqual({ stem: '.env', ext: '' });
    expect(splitName('README')).toEqual({ stem: 'README', ext: '' });
  });
  it('uniqueName', () => {
    expect(uniqueName([], 'a.md')).toBe('a.md');
    expect(uniqueName(['a.md'], 'a.md')).toBe('a copy.md');
    expect(uniqueName(['a.md', 'a copy.md'], 'a.md')).toBe('a copy 2.md');
    expect(uniqueName(new Set(['a.md', 'a copy.md', 'a copy 2.md']), 'a.md')).toBe('a copy 3.md');
    expect(uniqueName(['docs'], 'docs')).toBe('docs copy');
    expect(uniqueName(['A.md'], 'a.md')).toBe('a.md');
  });
});

describe('paths', () => {
  it('normalizes', () => {
    expect(normalizePath('')).toBe('/');
    expect(normalizePath('a//b/./c/')).toBe('/a/b/c');
    expect(normalizePath('/a/b/../../..')).toBe('/');
  });
  it('joins and splits', () => {
    expect(joinPath('/a', 'b', 'c.md')).toBe('/a/b/c.md');
    expect(splitPath('/a/b')).toEqual(['a', 'b']);
    expect(splitParent('/a/b.md')).toEqual({ parent: '/a', name: 'b.md' });
    expect(splitParent('/')).toEqual({ parent: '/', name: '' });
  });
});
