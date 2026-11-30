import {
  CreateShareResponseSchema,
  ListSharesResponseSchema,
  SHARE_PATH_PREFIX,
  isId,
  type ShareDto,
} from '@folio/shared';
import { bool, parse, parseExpires, str } from '../args.ts';
import { OwnerBackend } from '../backend.ts';
import type { Ctx } from '../context.ts';
import { CliError, EXIT, notFound, usage } from '../errors.ts';
import { emit, note } from '../output.ts';

export interface ShareOpts {
  edit?: boolean;
  label?: string;
  expires?: string;
  fresh?: boolean;
}

export interface ShareResult {
  share: ShareDto;
  url: string;
  reused: boolean;
}

/** Create a share, or reuse the active one with the same permission. Always yields a full link or throws. */
export async function shareTarget(
  ob: OwnerBackend,
  targetId: string,
  o: ShareOpts,
  ctx?: Ctx,
): Promise<ShareResult> {
  const res = await ob.client.json(CreateShareResponseSchema, 'POST', '/api/shares', {
    json: {
      target_id: targetId,
      permission: o.edit ? 'edit' : 'view',
      label: o.label ?? null,
      expires_at: o.expires ? parseExpires(o.expires) : null,
      reuse: !o.fresh,
    },
  });
  const url =
    res.share.url ?? (res.token ? `${ob.client.baseUrl}${SHARE_PATH_PREFIX}${res.token}` : null);
  if (!url) {
    throw new CliError(
      EXIT.conflict,
      'share_url_unavailable',
      `A ${res.share.permission} link already exists for this item (${res.share.id}) but its URL cannot be shown ` +
        `(created before links were stored, or hidden from read-only tokens). Run again with --new to create a fresh link.`,
    );
  }
  if (res.reused && ctx && (o.label || o.expires))
    note(ctx, 'Reused the existing link; --label/--expires apply only to new links (use --new).');
  return { share: res.share, url, reused: res.reused };
}

export async function shareCmd(argv: string[], ctx: Ctx) {
  const p = parse(
    argv,
    {
      edit: { type: 'boolean' },
      expires: { type: 'string' },
      label: { type: 'string' },
      new: { type: 'boolean' },
    },
    { min: 1, max: 1 },
  );
  const ob = await OwnerBackend.open(ctx);
  const item = ob.resolve(p.positionals[0]!);
  if (!item) throw notFound(`Nothing at ${p.positionals[0]}`);
  const id = item.type === 'file' ? item.file.id : item.folder.id;
  const r = await shareTarget(
    ob,
    id,
    {
      edit: bool(p.values.edit),
      label: str(p.values.label),
      expires: str(p.values.expires),
      fresh: bool(p.values.new),
    },
    ctx,
  );
  emit(ctx, { path: item.path, url: r.url, reused: r.reused, share: r.share }, r.url);
}

export async function sharesCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, {}, { max: 1 });
  const ob = await OwnerBackend.open(ctx);
  let target: string | undefined;
  if (p.positionals[0]) {
    const item = ob.resolve(p.positionals[0]);
    if (!item) throw notFound(`Nothing at ${p.positionals[0]}`);
    target = item.type === 'file' ? item.file.id : item.folder.id;
  }
  const { shares } = await ob.client.json(ListSharesResponseSchema, 'GET', '/api/shares', {
    query: { target },
  });
  const rows = shares.map((s) => ({ ...s, path: ob.index.pathOf(s.target_id) }));
  const text = rows.map((s) =>
    [
      s.id,
      s.permission.padEnd(4),
      s.path,
      s.expires_at ? `expires ${s.expires_at}` : 'no expiry',
      s.url ?? '(link not recoverable)',
    ].join('  '),
  );
  emit(ctx, { shares: rows }, text.length ? text : 'No shares.');
}

export async function unshareCmd(argv: string[], ctx: Ctx) {
  const p = parse(argv, {}, { min: 1, max: 1 });
  const id = p.positionals[0]!;
  if (!isId('s', id)) throw usage('unshare takes a share id (s_…); see `folio shares`');
  const ob = await OwnerBackend.open(ctx);
  await ob.client.none('DELETE', `/api/shares/${id}`);
  emit(ctx, { revoked: id }, `revoked ${id}`);
}
