import { API_TOKEN_PREFIX, MeResponseSchema } from '@folio/shared';
import { parse, str } from '../args.ts';
import { ApiClient } from '../client.ts';
import {
  clearConfig,
  configPath,
  loadConfig,
  normalizeUrl,
  readStored,
  saveConfig,
} from '../config.ts';
import type { Ctx } from '../context.ts';
import { usage } from '../errors.ts';
import { emit } from '../output.ts';

export async function loginCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, { url: { type: 'string' }, token: { type: 'string' } }, { max: 0 });
  const stored = await readStored(ctx);
  let url = str(p.values.url) ?? ctx.env.FOLIO_URL;
  let token = str(p.values.token) ?? ctx.env.FOLIO_TOKEN;
  if (token === '-') token = undefined;
  if (!token && !ctx.stdinIsTTY) token = (await ctx.readStdin()).trim() || undefined;
  if (ctx.stdinIsTTY) {
    if (!url)
      url =
        (await ctx.prompt(`Folio URL${stored.url ? ` [${stored.url}]` : ''}: `)).trim() ||
        stored.url;
    if (!token)
      token = (await ctx.prompt('API token (folt_…, created under Account → API tokens): ')).trim();
  }
  url ??= stored.url;
  if (!url) throw usage('Missing --url (e.g. --url https://folio.example.com)');
  if (!token) throw usage('Missing token: pass --token, pipe it on stdin, or answer the prompt');
  if (!token.startsWith(API_TOKEN_PREFIX)) throw usage(`API tokens start with ${API_TOKEN_PREFIX}`);
  url = normalizeUrl(url);
  const me = await new ApiClient(url, ctx.fetch, token).json(MeResponseSchema, 'GET', '/api/me');
  const path = await saveConfig(ctx, { url, token });
  emit(
    ctx,
    { url, user: me.user, token: me.token ?? null, config: path },
    `Logged in to ${url} as ${me.user.email}${me.token ? ` (${me.token.scope} token "${me.token.name}")` : ''}. Saved ${path}`,
  );
}

export async function logoutCmd(argv: string[], ctx: Ctx) {
  parse(argv, {}, { max: 0 });
  const removed = await clearConfig(ctx);
  emit(
    ctx,
    { logged_out: removed, config: configPath(ctx) },
    removed ? `Removed ${configPath(ctx)}` : 'Not logged in.',
  );
}

export async function whoamiCmd(argv: string[], ctx: Ctx) {
  parse(argv, {}, { max: 0 });
  const cfg = await loadConfig(ctx);
  const me = await new ApiClient(cfg.url, ctx.fetch, cfg.token).json(
    MeResponseSchema,
    'GET',
    '/api/me',
  );
  const t = me.token;
  emit(ctx, { url: cfg.url, user: me.user, token: t ?? null, limits: me.limits }, [
    `${me.user.name} <${me.user.email}> (${me.user.role}) at ${cfg.url}`,
    t
      ? `token: ${t.name} (${t.scope})${t.expires_at ? `, expires ${t.expires_at}` : ', no expiry'}`
      : 'token: none (session)',
  ]);
}
