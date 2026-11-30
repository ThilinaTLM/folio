import { expect, it } from 'vitest';
import committed from '../../cli/contract.json' with { type: 'json' };
import { contractJson } from './contract.ts';

it('cli/contract.json is up to date (pnpm --filter @folio/shared contract)', () => {
  expect(JSON.stringify(committed, null, 2) + '\n').toBe(contractJson());
});
