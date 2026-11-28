#!/usr/bin/env node
/**
 * Copies Excalidraw's fonts into `static/excalidraw-assets/fonts/` (gitignored), so they are served from our
 * own origin (`window.EXCALIDRAW_ASSET_PATH = '/excalidraw-assets/'`) instead of Excalidraw's CDN.
 * Idempotent: skipped when the installed @excalidraw/excalidraw version is already copied.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dest = join(root, 'static', 'excalidraw-assets');
const pkgDir = join(root, 'node_modules', '@excalidraw', 'excalidraw');
const version = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version;
const stamp = join(dest, '.version');

if (existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === version) {
  console.log(`[excalidraw] fonts for ${version} already in static/excalidraw-assets, skipping`);
} else {
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  cpSync(join(pkgDir, 'dist', 'prod', 'fonts'), join(dest, 'fonts'), { recursive: true });
  writeFileSync(stamp, version + '\n');
  console.log(`[excalidraw] copied fonts for ${version} into static/excalidraw-assets`);
}
