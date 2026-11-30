import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { authError, usage } from './errors.ts';
import { configDir, type Ctx } from './context.ts';

export interface Config {
  url: string;
  token: string;
}

export const configPath = (ctx: Pick<Ctx, 'env' | 'platform'>) =>
  join(configDir(ctx.env, ctx.platform), 'config.json');

export function normalizeUrl(input: string): string {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    throw usage(`"${input}" is not a valid URL (expected https://folio.example.com)`);
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:')
    throw usage('The URL must start with http:// or https://');
  return u.origin + u.pathname.replace(/\/+$/, '');
}

export async function readStored(ctx: Ctx): Promise<Partial<Config>> {
  try {
    const raw = JSON.parse(await readFile(configPath(ctx), 'utf8')) as Partial<Config>;
    return {
      url: typeof raw.url === 'string' ? raw.url : undefined,
      token: typeof raw.token === 'string' ? raw.token : undefined,
    };
  } catch {
    return {};
  }
}

/** Stored config with `FOLIO_URL` / `FOLIO_TOKEN` overrides. Throws an auth error (exit 3) when incomplete. */
export async function loadConfig(ctx: Ctx): Promise<Config> {
  const stored = await readStored(ctx);
  const url = ctx.env.FOLIO_URL || stored.url;
  const token = ctx.env.FOLIO_TOKEN || stored.token;
  if (!url || !token)
    throw authError('Not logged in. Run `folio login` (or set FOLIO_URL and FOLIO_TOKEN).');
  return { url: normalizeUrl(url), token };
}

export async function saveConfig(ctx: Ctx, cfg: Config): Promise<string> {
  const path = configPath(ctx);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  await chmod(path, 0o600).catch(() => {});
  return path;
}

export async function clearConfig(ctx: Ctx): Promise<boolean> {
  try {
    await readFile(configPath(ctx));
  } catch {
    return false;
  }
  await rm(configPath(ctx), { force: true });
  return true;
}
