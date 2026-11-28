#!/usr/bin/env node
/**
 * Downloads the pinned jgraph/drawio release (only `src/main/webapp`) into `static/drawio/`, which is
 * gitignored and served same-origin at `/drawio/` (docs/proposals/infrastructure.md). Idempotent: when
 * `static/drawio/.version` already holds the pinned version, nothing is downloaded.
 *
 *   node scripts/fetch-drawio-assets.mjs            # fetch if missing or another version
 *   node scripts/fetch-drawio-assets.mjs --force    # fetch again
 *
 * Wired as `predev` / `prebuild`. A failure (offline, GitHub down) never fails the build: it warns and
 * exits 0, and the app shows a "draw.io assets missing" state with the raw XML still viewable.
 * Set FOLIO_SKIP_DRAWIO=1 to skip entirely (CI jobs that do not ship the editor).
 *
 * Needs `tar` on PATH (Linux, macOS, Windows 10+).
 */
import { spawnSync } from 'node:child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

/** The pinned draw.io release. Bump deliberately: embed protocol and UI change between versions. */
export const DRAWIO_VERSION = '32.7.7';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dest = join(root, 'static', 'drawio');
const stamp = join(dest, '.version');

/** Not used by the embedded editor in production: dev sources, desktop/Java/PWA packaging, templates, other hosts' pages. */
const PRUNE = [
  'WEB-INF',
  'META-INF',
  'js/diagramly',
  'js/grapheditor',
  'js/integrate.min.js',
  'js/viewer.min.js',
  'js/viewer-static.min.js',
  'js/embed.dev.js',
  'service-worker.js',
  'service-worker.js.map',
  'workbox-05b6c01b.js',
  'workbox-05b6c01b.js.map',
  'templates',
  'connect',
  'monday-app-association.json',
  'teams.html',
  'onedrive3.html',
  'js/onedrive',
  'js/simplepeer',
  'js/gliffy',
  'resources/CONTRIBUTING.md',
];

function installed() {
  return (
    existsSync(stamp) &&
    readFileSync(stamp, 'utf8').trim() === DRAWIO_VERSION &&
    existsSync(join(dest, 'index.html'))
  );
}

async function main() {
  if (process.env.FOLIO_SKIP_DRAWIO) return console.log('[drawio] FOLIO_SKIP_DRAWIO set, skipping');
  if (!process.argv.includes('--force') && installed())
    return console.log(`[drawio] ${DRAWIO_VERSION} already in static/drawio, skipping`);

  const url = `https://codeload.github.com/jgraph/drawio/tar.gz/refs/tags/v${DRAWIO_VERSION}`;
  const work = join(tmpdir(), `folio-drawio-${process.pid}`);
  const archive = join(work, 'drawio.tar.gz');
  const out = join(work, 'webapp');
  rmSync(work, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  try {
    console.log(`[drawio] downloading v${DRAWIO_VERSION} (about 55 MB)…`);
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} from ${url}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(archive));

    const r = spawnSync(
      'tar',
      [
        '-xzf',
        archive,
        '-C',
        out,
        '--strip-components=4',
        `drawio-${DRAWIO_VERSION}/src/main/webapp`,
      ],
      { stdio: 'inherit' },
    );
    if (r.status !== 0) throw new Error('tar failed to extract the webapp folder');
    for (const p of PRUNE) rmSync(join(out, p), { recursive: true, force: true });
    if (!existsSync(join(out, 'index.html')))
      throw new Error('the archive has no webapp/index.html');

    rmSync(dest, { recursive: true, force: true });
    mkdirSync(dirname(dest), { recursive: true });
    await cp(out, dest, { recursive: true });
    writeFileSync(stamp, DRAWIO_VERSION + '\n');
    console.log(`[drawio] installed v${DRAWIO_VERSION} into static/drawio`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.warn(`[drawio] could not fetch the draw.io assets: ${e.message}`);
  console.warn(
    '[drawio] the editor will show "draw.io assets missing"; run `pnpm --filter web assets` once you are online.',
  );
});
