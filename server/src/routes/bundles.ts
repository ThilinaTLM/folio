import {
  AssetsMissingRequestSchema,
  BundleManifestSchema,
  FileIdSchema,
  Sha256Schema,
} from '@folio/shared';
import { Hono } from 'hono';
import type { AppEnv } from '../env.ts';
import { err, json, jsonBody, noContent, parseWith, readLimited } from '../lib/http.ts';
import { bundleFromZip, commitBundle, missingAssets, putAsset } from '../services/bundle.ts';
import { liveFile, type Ctx } from '../services/files.ts';

export const bundleRoutes = new Hono<AppEnv>();

const ctxOf = (c: { env: AppEnv['Bindings']; var: AppEnv['Variables'] }): Ctx => ({
  env: c.env,
  db: c.var.db,
  limits: c.var.limits,
});

bundleRoutes.put('/:id/assets/:sha256', async (c) => {
  const file = await liveFile(c.var.db, c.var.user.id, parseWith(FileIdSchema, c.req.param('id')));
  await putAsset(ctxOf(c), file, parseWith(Sha256Schema, c.req.param('sha256')), c.req.raw);
  return noContent();
});

bundleRoutes.post('/:id/assets/missing', async (c) => {
  const file = await liveFile(c.var.db, c.var.user.id, parseWith(FileIdSchema, c.req.param('id')));
  const body = await jsonBody(c, AssetsMissingRequestSchema);
  return json(c, { missing: await missingAssets(ctxOf(c), file, body.hashes) });
});

bundleRoutes.put('/:id/bundle', async (c) => {
  const file = await liveFile(c.var.db, c.var.user.id, parseWith(FileIdSchema, c.req.param('id')));
  const actor = { userId: c.var.user.id, shareId: null };
  const type = (c.req.header('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  let res;
  if (type === 'application/zip' || type === 'application/x-zip-compressed') {
    res = await bundleFromZip(ctxOf(c), c.var.user.id, file, c.req.raw, actor);
  } else if (type === 'application/json') {
    res = await commitBundle(
      ctxOf(c),
      c.var.user.id,
      file,
      parseWith(BundleManifestSchema, await readJson(c)),
      actor,
    );
  } else {
    throw err('bad_request', 'Send application/json (manifest) or application/zip');
  }
  return json(c, res.body, 200, res.rev);
});

export async function readJson(c: {
  req: { raw: Request };
  var: AppEnv['Variables'];
}): Promise<unknown> {
  const bytes = await readLimited(c.req.raw, c.var.limits.max_file_bytes);
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw err('bad_request', 'Expected a JSON body');
  }
}
