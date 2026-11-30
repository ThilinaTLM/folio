import { DRAWIO_CSP } from '@folio/shared';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** `static/_headers`, parsed into `pattern -> { header -> value }` (Cloudflare's format: a path, then indented headers). */
function parse(text: string): Map<string, Map<string, string>> {
  const rules = new Map<string, Map<string, string>>();
  let current: Map<string, string> | undefined;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      current = new Map();
      rules.set(line.trim(), current);
      continue;
    }
    const i = line.indexOf(':');
    current!.set(line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim());
  }
  return rules;
}

const rules = parse(
  readFileSync(fileURLToPath(new URL('../../../static/_headers', import.meta.url)), 'utf8'),
);

describe('static/_headers', () => {
  it('gives /drawio/* exactly the shared draw.io CSP, since those files skip the Worker', () => {
    const drawio = rules.get('/drawio/*')!;
    expect(drawio.get('content-security-policy')).toBe(DRAWIO_CSP);
    expect(drawio.get('x-content-type-options')).toBe('nosniff');
  });

  it('caches only content-hashed build output as immutable', () => {
    for (const [pattern, headers] of rules) {
      if (headers.get('cache-control')?.includes('immutable'))
        expect(pattern).toBe('/_app/immutable/*');
    }
    expect(rules.get('/_app/immutable/*')!.get('cache-control')).toContain('max-age=31536000');
  });

  it('stays within the platform limits', () => {
    expect(rules.size).toBeLessThanOrEqual(100);
    for (const [, headers] of rules)
      for (const [k, v] of headers) expect(`  ${k}: ${v}`.length).toBeLessThanOrEqual(2000);
  });
});
