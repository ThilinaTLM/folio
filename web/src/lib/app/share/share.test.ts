import { describe, expect, it } from 'vitest';
import { shareCrumbs } from './share.ts';

describe('shareCrumbs', () => {
  it('starts at the shared folder', () => {
    expect(shareCrumbs('fols_t', { name: 'acme' }, [])).toEqual([
      { label: 'acme', href: '/s/fols_t' },
    ]);
  });

  it('links every folder below it by its path in the share, encoded', () => {
    expect(
      shareCrumbs('fols_t', { name: 'acme' }, [{ name: 'q3 plans' }, { name: 'a/b?' }]),
    ).toEqual([
      { label: 'acme', href: '/s/fols_t' },
      { label: 'q3 plans', href: '/s/fols_t/q3%20plans' },
      { label: 'a/b?', href: '/s/fols_t/q3%20plans/a%2Fb%3F' },
    ]);
  });
});
