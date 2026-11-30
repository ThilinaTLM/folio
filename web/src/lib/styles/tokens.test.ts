/**
 * Components use semantic tokens only (docs/architecture/design-system.md): the primitive palette
 * (--gray-*, --accent-*) may appear only in tokens.css, plus the two places that show it as sample text.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '../..');
const ALLOWED = new Set([
  'lib/styles/tokens.css', // defines the primitive layer
  'lib/tokens.ts', // parses tokens.css for /design (doc comment example)
  'routes/design/+page.svelte', // shows a semantic mapping as sample code
]);
const PRIMITIVE = /var\(\s*--(gray|accent)-/;

function* sources(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* sources(p);
    else if (/\.(svelte|css|ts)$/.test(e.name) && !e.name.endsWith('.test.ts')) yield p;
  }
}

describe('design tokens', () => {
  it('uses the primitive palette only in tokens.css', () => {
    const offenders: string[] = [];
    for (const file of sources(SRC)) {
      const rel = relative(SRC, file).split('\\').join('/');
      if (ALLOWED.has(rel)) continue;
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (PRIMITIVE.test(line)) offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(offenders, 'use semantic tokens (--color-*) instead').toEqual([]);
  });
});
