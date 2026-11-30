import { writeFileSync } from 'node:fs';
import { contractJson } from '../src/contract.ts';

const out = new URL('../../cli/contract.json', import.meta.url);
writeFileSync(out, contractJson());
console.log(`wrote ${out.pathname}`);
