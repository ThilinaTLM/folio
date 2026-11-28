/** HTML bundles: assets by content hash, manifest commit, server-side unzip (docs/proposals/file-kinds.md#html). */
import {
  BUNDLE_CONTENT_TYPE,
  BundleManifestSchema,
  type BundleManifest,
  type ContentSaveResponse,
} from '@folio/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { unzipSync, type UnzipFileInfo } from 'fflate';
import { files, type FileRow } from '../db/schema.ts';
import { fileDto } from '../lib/dto.ts';
import { err, readLimited } from '../lib/http.ts';
import { mimeFor } from '../lib/mime.ts';
import { commit } from '../lib/tree.ts';
import { nowIso, sha256Hex } from '../lib/util.ts';
import { assetKey, contentKey, deleteKeys, listAssets } from './blobs.ts';
import type { Actor, Ctx } from './files.ts';

const MAX_ENTRIES = 10_000;

export function assertHtmlFile(file: FileRow): void {
  if (file.kind !== 'html') throw err('bad_request', 'Only HTML files can have a bundle');
}

export async function putAsset(
  ctx: Ctx,
  file: FileRow,
  sha256: string,
  req: Request,
): Promise<void> {
  assertHtmlFile(file);
  const key = assetKey(file.id, sha256);
  if (await ctx.env.BUCKET.head(key)) return; // idempotent
  const bytes = await readLimited(req, ctx.limits.max_file_bytes);
  if ((await sha256Hex(bytes)) !== sha256)
    throw err('bad_request', 'The body does not match the sha256 in the URL');
  await ctx.env.BUCKET.put(key, bytes);
}

export async function missingAssets(ctx: Ctx, file: FileRow, hashes: string[]): Promise<string[]> {
  assertHtmlFile(file);
  const have = await listAssets(ctx.env, file.id);
  return [...new Set(hashes)].filter((h) => !have.has(h));
}

function validPath(p: string): boolean {
  if (!p || p.length > 512 || p.startsWith('/') || p.includes('\\') || p.includes('\0'))
    return false;
  return p.split('/').every((s) => s !== '' && s !== '.' && s !== '..');
}

export async function commitBundle(
  ctx: Ctx,
  ownerId: string,
  file: FileRow,
  manifest: BundleManifest,
  actor: Actor,
): Promise<{ body: ContentSaveResponse; rev?: number }> {
  assertHtmlFile(file);
  const entries = Object.entries(manifest);
  if (entries.length > MAX_ENTRIES)
    throw err('bad_request', `A bundle can have at most ${MAX_ENTRIES} files`);
  for (const [p] of entries)
    if (!validPath(p)) throw err('bad_request', `Invalid path in the manifest: ${p}`, { path: p });
  if (!manifest['index.html']) throw err('bad_request', 'A bundle needs an index.html');
  const { max_file_bytes, max_bundle_bytes } = ctx.limits;
  let total = 0;
  for (const [, e] of entries) {
    if (e.size > max_file_bytes)
      throw err('file_too_large', 'A bundle file is too large', {
        limit: max_file_bytes,
        size: e.size,
      });
    total += e.size;
  }
  if (total > max_bundle_bytes)
    throw err('bundle_too_large', 'The bundle is too large', {
      limit: max_bundle_bytes,
      size: total,
    });
  const have = await listAssets(ctx.env, file.id);
  const missing = [...new Set(entries.map(([, e]) => e.sha256))].filter((h) => !have.has(h));
  if (missing.length)
    throw err('missing_assets', 'Some assets have not been uploaded', { missing });
  for (const [p, e] of entries) {
    if (have.get(e.sha256) !== e.size)
      throw err('bad_request', `Size mismatch for ${p}`, { path: p });
  }

  const sorted = Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  const bytes = new TextEncoder().encode(JSON.stringify(sorted));
  const hash = await sha256Hex(bytes);
  if (hash === file.hash && file.contentType === BUNDLE_CONTENT_TYPE) {
    return { body: { file: fileDto(file), unchanged: true } };
  }
  await ctx.env.BUCKET.put(contentKey(file.id, hash), bytes);
  const next: FileRow = {
    ...file,
    hash,
    size: total,
    contentType: BUNDLE_CONTENT_TYPE,
    updatedAt: nowIso(),
    updatedByUserId: actor.userId,
    updatedByShareId: actor.shareId,
  };
  const rev = await commit(ctx.db, ownerId, [
    ctx.db
      .update(files)
      .set({
        hash,
        size: total,
        contentType: next.contentType,
        updatedAt: next.updatedAt,
        updatedByUserId: actor.userId,
        updatedByShareId: actor.shareId,
      })
      .where(and(eq(files.id, file.id), isNull(files.deletedAt))),
  ]);
  if (file.hash !== hash) await deleteKeys(ctx.env, [contentKey(file.id, file.hash)]);
  return { body: { file: fileDto(next), unchanged: false }, rev };
}

export async function bundleFromZip(
  ctx: Ctx,
  ownerId: string,
  file: FileRow,
  req: Request,
  actor: Actor,
) {
  assertHtmlFile(file);
  const { max_zip_upload_bytes, max_file_bytes, max_bundle_bytes } = ctx.limits;
  const zipBytes = await readLimited(req, max_zip_upload_bytes, 'bundle_too_large');

  // Zip-bomb guard: judged on the sizes the archive declares (fflate allocates exactly that much per entry),
  // then re-checked against what was actually produced.
  let declared = 0;
  let count = 0;
  const filter = (f: UnzipFileInfo): boolean => {
    if (f.name.endsWith('/')) return false;
    count++;
    if (count > MAX_ENTRIES)
      throw err('bad_request', `A zip can have at most ${MAX_ENTRIES} files`);
    if (f.originalSize > max_file_bytes)
      throw err('file_too_large', `"${f.name}" is too large once unzipped`, {
        limit: max_file_bytes,
        size: f.originalSize,
      });
    declared += f.originalSize;
    if (declared > max_bundle_bytes)
      throw err('bundle_too_large', 'The zip is too large once unzipped', {
        limit: max_bundle_bytes,
        size: declared,
      });
    return true;
  };
  let raw: Record<string, Uint8Array>;
  try {
    raw = unzipSync(zipBytes, { filter });
  } catch (e) {
    if (e instanceof Error && e.name === 'FolioError') throw e;
    throw err('bad_request', 'That is not a valid zip file');
  }

  const kept = Object.keys(raw).filter((n) => {
    const base = n.split('/').pop()!;
    return !n.startsWith('__MACOSX/') && !base.startsWith('._') && base !== '.DS_Store';
  });
  // A zip of a folder has everything under one top-level directory: drop it.
  let strip = '';
  if (!kept.includes('index.html')) {
    const tops = new Set(kept.map((n) => n.split('/')[0]));
    if (tops.size === 1 && kept.every((n) => n.includes('/'))) strip = [...tops][0]! + '/';
  }
  const names = kept.map((n) => ({ from: n, to: n.slice(strip.length) }));
  const manifest: BundleManifest = {};
  let actual = 0;
  for (const { from, to: name } of names) {
    const data = raw[from]!;
    if (!validPath(name))
      throw err('bad_request', `Unsafe path in the zip: ${name}`, { path: name });
    if (data.byteLength > max_file_bytes)
      throw err('file_too_large', `"${name}" is too large once unzipped`, {
        limit: max_file_bytes,
        size: data.byteLength,
      });
    actual += data.byteLength;
    if (actual > max_bundle_bytes)
      throw err('bundle_too_large', 'The zip is too large once unzipped', {
        limit: max_bundle_bytes,
        size: actual,
      });
    const sha = await sha256Hex(data);
    await ctx.env.BUCKET.put(assetKey(file.id, sha), data);
    manifest[name] = { sha256: sha, size: data.byteLength, content_type: mimeFor(name) };
  }
  if (!manifest['index.html'])
    throw err('bad_request', 'The zip needs an index.html at its top level');
  return commitBundle(ctx, ownerId, file, BundleManifestSchema.parse(manifest), actor);
}
