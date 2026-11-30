import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { bool, parse, str } from '../args.ts';
import type { Ctx } from '../context.ts';
import { CliError, EXIT, conflict, usage } from '../errors.ts';
import { emit, note } from '../output.ts';
import { DEFAULT_REPO, VERSION } from '../version.ts';
import { extractZip } from '../zip.ts';

const ReleaseSchema = z.array(
  z.object({
    tag_name: z.string(),
    draft: z.boolean().optional(),
    prerelease: z.boolean().optional(),
    assets: z.array(z.object({ name: z.string(), browser_download_url: z.string() })),
  }),
);

export function platformId(platform: string, arch: string): string {
  const os = platform === 'win32' ? 'windows' : platform;
  return `${os}-${arch}`;
}

export const archiveName = (id: string) =>
  `folio-${id}.${id.startsWith('windows') ? 'zip' : 'tar.gz'}`;

/** Parse a `SHA256SUMS` file (`<hex>  <name>` lines) and find the hash of `name`. */
export function checksumFor(sums: string, name: string): string | undefined {
  for (const line of sums.split('\n')) {
    const m = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/.exec(line);
    if (m && m[2] === name) return m[1];
  }
  return undefined;
}

async function isSea(): Promise<boolean> {
  try {
    const sea = await import('node:sea');
    return sea.isSea();
  } catch {
    return false;
  }
}

export async function updateCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, { check: { type: 'boolean' }, repo: { type: 'string' } }, { max: 0 });
  const repo = str(p.values.repo) ?? ctx.env.FOLIO_CLI_REPO ?? DEFAULT_REPO;
  const get = async (url: string) => {
    const res = await ctx
      .fetch(url, { headers: { 'User-Agent': 'folio-cli', Accept: 'application/vnd.github+json' } })
      .catch((e) => {
        throw new CliError(
          EXIT.server,
          'network',
          `Cannot reach GitHub: ${e instanceof Error ? e.message : e}`,
        );
      });
    if (!res.ok)
      throw new CliError(
        EXIT.server,
        `http_${res.status}`,
        `GitHub returned ${res.status} for ${url}`,
      );
    return res;
  };
  const releases = ReleaseSchema.parse(
    await (await get(`https://api.github.com/repos/${repo}/releases?per_page=30`)).json(),
  );
  const rel = releases.find((r) => r.tag_name.startsWith('cli-v') && !r.draft && !r.prerelease);
  if (!rel) throw new CliError(EXIT.notFound, 'not_found', `No cli-v* release found in ${repo}`);
  const latest = rel.tag_name.slice('cli-v'.length);
  if (latest === VERSION)
    return emit(
      ctx,
      { current: VERSION, latest, updated: false },
      `folio ${VERSION} is up to date.`,
    );
  if (bool(p.values.check))
    return emit(
      ctx,
      { current: VERSION, latest, updated: false },
      `folio ${latest} is available (you have ${VERSION}). Run \`folio update\`.`,
    );
  if (!(await isSea()))
    throw usage(
      '`folio update` replaces the standalone binary; this copy runs from a Node script. Install the binary (cli/install.sh) or update your checkout.',
    );

  const id = platformId(ctx.platform, ctx.arch);
  const name = archiveName(id);
  const asset = rel.assets.find((a) => a.name === name);
  const sums = rel.assets.find((a) => a.name === 'SHA256SUMS');
  if (!asset || !sums)
    throw new CliError(
      EXIT.notFound,
      'not_found',
      `Release ${rel.tag_name} has no ${name} or SHA256SUMS`,
    );
  const expected = checksumFor(await (await get(sums.browser_download_url)).text(), name);
  if (!expected) throw conflict('checksum', `SHA256SUMS has no entry for ${name}`);
  const data = new Uint8Array(await (await get(asset.browser_download_url)).arrayBuffer());
  const actual = createHash('sha256').update(data).digest('hex');
  if (actual !== expected)
    throw conflict('checksum', `Checksum mismatch for ${name}: refusing to install`);

  const tmp = await mkdtemp(join(tmpdir(), 'folio-update-'));
  try {
    const exeName = ctx.platform === 'win32' ? 'folio.exe' : 'folio';
    if (name.endsWith('.zip')) await extractZip(data, tmp);
    else {
      await writeFile(join(tmp, name), data);
      const r = spawnSync('tar', ['-xzf', name], { cwd: tmp });
      if (r.status !== 0)
        throw new CliError(EXIT.server, 'extract', 'Could not extract the archive with tar');
    }
    const fresh = join(tmp, exeName);
    await readFile(fresh); // exists?
    const target = process.execPath;
    const staged = `${target}.new`;
    await writeFile(staged, await readFile(fresh));
    await chmod(staged, 0o755);
    if (ctx.platform === 'win32') {
      await rm(`${target}.old`, { force: true });
      await rename(target, `${target}.old`);
    }
    await rename(staged, target);
    note(ctx, `Updated ${target}`);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  emit(ctx, { current: VERSION, latest, updated: true }, `Updated folio ${VERSION} -> ${latest}`);
}
