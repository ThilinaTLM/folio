// Bundle src/main.ts into dist/folio.mjs with the skill data embedded.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

function git(args, fallback) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return fallback;
  }
}

/** `git@github.com:owner/name.git` or `https://github.com/owner/name(.git)` → `owner/name`. */
export function repoSlug(remote) {
  const m = /github\.com[:/]+([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(remote ?? '');
  return m ? m[1] : '';
}

function walk(dir, out = {}, base = dir) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out, base);
    else out[relative(base, p).split(sep).join('/')] = readFileSync(p, 'utf8');
  }
  return out;
}

// Replace src/bundled.ts with the files found in skill-data/ at build time.
const embedSkillData = {
  name: 'embed-skill-data',
  setup(b) {
    b.onLoad({ filter: /src[\\/]bundled\.ts$/ }, () => {
      let files = {};
      try {
        files = walk(join(root, 'skill-data'));
      } catch {
        /* no skill data yet */
      }
      return {
        loader: 'js',
        contents: `export function bundledSkillFiles() { return ${JSON.stringify(files)}; }`,
      };
    });
  },
};

const version = process.env.FOLIO_CLI_VERSION || pkg.version;
const sha =
  process.env.GITHUB_SHA?.slice(0, 7) || git(['rev-parse', '--short=7', 'HEAD'], 'unknown');
const repo = repoSlug(git(['remote', 'get-url', 'origin'], ''));

mkdirSync(join(root, 'dist'), { recursive: true });
const common = {
  entryPoints: [join(root, 'src/main.ts')],
  bundle: true,
  platform: 'node',
  target: 'node24',
  minify: false,
  legalComments: 'none',
  define: {
    __FOLIO_VERSION__: JSON.stringify(version),
    __FOLIO_SHA__: JSON.stringify(sha),
    __FOLIO_REPO__: JSON.stringify(repo),
  },
  plugins: [embedSkillData],
  logLevel: 'info',
};
// dist/folio.mjs: runs with Node. dist/folio.cjs: the entry of the standalone binary (SEA main scripts are CommonJS).
await build({
  ...common,
  outfile: join(root, 'dist/folio.mjs'),
  format: 'esm',
  banner: { js: '#!/usr/bin/env node\n' },
});
await build({ ...common, outfile: join(root, 'dist/folio.cjs'), format: 'cjs' });
chmodSync(join(root, 'dist/folio.mjs'), 0o755);
