/** Signed capability URLs for sandboxed content: `<USERCONTENT_ORIGIN>/raw/t/<id>.<hash>.<exp>.<sig>/<path>`. */
import { BUNDLE_CONTENT_TYPE, type RawUrlResponse } from '@folio/shared';
import type { FileRow } from '../db/schema.ts';
import type { Bindings } from '../env.ts';
import { hmac, safeEqual } from '../lib/util.ts';

export const RAW_URL_TTL_SECONDS = 600;

export async function signRaw(
  env: Bindings,
  fileId: string,
  hash: string,
  exp: number,
): Promise<string> {
  const sig = await hmac(env.RAW_URL_SECRET, `raw.${fileId}.${hash}.${exp}`);
  return `${fileId}.${hash}.${exp}.${sig}`;
}

/** Returns the file id and hash the token was issued for, or null if the signature is wrong or expired. */
export async function verifyRaw(
  env: Bindings,
  token: string,
): Promise<{ fileId: string; hash: string } | null> {
  const [fileId, hash, expStr, sig] = token.split('.');
  const exp = Number(expStr);
  if (!fileId || !hash || !sig || !Number.isFinite(exp)) return null;
  if (!safeEqual(await hmac(env.RAW_URL_SECRET, `raw.${fileId}.${hash}.${exp}`), sig)) return null;
  if (exp < Date.now() / 1000) return null;
  return { fileId, hash };
}

export async function rawUrlFor(env: Bindings, file: FileRow): Promise<RawUrlResponse> {
  const exp = Math.floor(Date.now() / 1000) + RAW_URL_TTL_SECONDS;
  const token = await signRaw(env, file.id, file.hash, exp);
  const last =
    file.contentType === BUNDLE_CONTENT_TYPE ? 'index.html' : encodeURIComponent(file.name);
  const origin = env.USERCONTENT_ORIGIN.replace(/\/$/, '');
  return {
    url: `${origin}/raw/t/${token}/${last}`,
    expires_at: new Date(exp * 1000).toISOString(),
  };
}
