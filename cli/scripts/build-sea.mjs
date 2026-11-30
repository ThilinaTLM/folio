// Build a standalone binary (Node single executable application) from dist/folio.cjs.
// Uses `node --build-sea` (Node >= 25.5) when available, else the `--experimental-sea-config` + postject flow.
// Output: dist/sea/folio[.exe]
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entry = join(root, 'dist/folio.cjs');
const outDir = join(root, 'dist/sea');
const exe = join(outDir, process.platform === 'win32' ? 'folio.exe' : 'folio');
const blob = join(outDir, 'sea-prep.blob');
const config = join(outDir, 'sea-config.json');

if (!existsSync(entry)) {
  console.error('dist/folio.cjs is missing: run `pnpm --filter @folio/cli build` first');
  process.exit(1);
}
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const hasBuildSea =
  spawnSync(process.execPath, ['--build-sea'], { encoding: 'utf8' }).stderr?.includes(
    'requires an argument',
  ) ?? false;
const seaConfig = {
  main: entry,
  output: hasBuildSea ? exe : blob,
  disableExperimentalSEAWarning: true,
  useCodeCache: false,
  useSnapshot: false,
};
writeFileSync(config, JSON.stringify(seaConfig, null, 2));

if (hasBuildSea) {
  execFileSync(process.execPath, ['--build-sea', config], { stdio: 'inherit' });
} else {
  execFileSync(process.execPath, ['--experimental-sea-config', config], { stdio: 'inherit' });
  copyFileSync(process.execPath, exe);
  if (process.platform !== 'win32') chmodSync(exe, 0o755);
  if (process.platform === 'darwin')
    spawnSync('codesign', ['--remove-signature', exe], { stdio: 'inherit' });
  const { inject } = await import('postject');
  await inject(exe, 'NODE_SEA_BLOB', (await import('node:fs')).readFileSync(blob), {
    sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
    ...(process.platform === 'darwin' ? { machoSegmentName: 'NODE_SEA' } : {}),
  });
  if (process.platform === 'darwin')
    spawnSync('codesign', ['--sign', '-', exe], { stdio: 'inherit' });
}
console.log(`built ${exe}`);
