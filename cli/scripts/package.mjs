// Archive dist/sea/folio[.exe] as dist/release/folio-<platform>.(tar.gz|zip) for the release workflow.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const os = { win32: 'windows' }[process.platform] ?? process.platform;
const id = `${os}-${process.arch}`;
const out = join(root, 'dist/release');
mkdirSync(out, { recursive: true });
if (process.platform === 'win32') {
  const archive = join(out, `folio-${id}.zip`);
  execFileSync('tar', ['-a', '-c', '-f', archive, '-C', join(root, 'dist/sea'), 'folio.exe'], {
    stdio: 'inherit',
  });
} else {
  const archive = join(out, `folio-${id}.tar.gz`);
  execFileSync('tar', ['-czf', archive, '-C', join(root, 'dist/sea'), 'folio'], {
    stdio: 'inherit',
  });
}
console.log(`packaged folio-${id}`);
