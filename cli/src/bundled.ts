/**
 * The bundled skill files: relative path (`folio/SKILL.md`, `folio/references/x.md`) → text.
 * This file is the development/test fallback that reads `cli/skill-data` from disk; `scripts/build.mjs` replaces
 * it with the embedded content at build time.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

function walk(dir: string, out: Record<string, string>, root: string) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out, root);
    else out[relative(root, p).split(sep).join('/')] = readFileSync(p, 'utf8');
  }
}

export function bundledSkillFiles(): Record<string, string> {
  const root = fileURLToPath(new URL('../skill-data', import.meta.url));
  const out: Record<string, string> = {};
  if (existsSync(root)) walk(root, out, root);
  return out;
}
