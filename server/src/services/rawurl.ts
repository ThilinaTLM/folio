/** Signed capability URLs for sandboxed content: `<USERCONTENT_ORIGIN>/raw/t/<id>.<hash>.<exp>.<sig>/<path>`. */
import { BUNDLE_CONTENT_TYPE, type RawUrlResponse } from '@folio/shared';
import type { FileRow } from '../db/schema.ts';
import type { Bindings } from '../env.ts';
import { hmac, safeEqual } from '../lib/util.ts';

export const RAW_URL_TTL_SECONDS = 600;
/**
 * Expiries are rounded up to this step, so every mint for the same file content within one step returns the same URL
 * and the browser cache can answer it (the response is `immutable` until the expiry). Lifetime: TTL to TTL + step.
 */
export const RAW_URL_STEP_SECONDS = 300;

export const rawExpiry = (nowMs = Date.now()) =>
  Math.ceil((Math.floor(nowMs / 1000) + RAW_URL_TTL_SECONDS) / RAW_URL_STEP_SECONDS) *
  RAW_URL_STEP_SECONDS;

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
): Promise<{ fileId: string; hash: string; exp: number } | null> {
  const [fileId, hash, expStr, sig] = token.split('.');
  const exp = Number(expStr);
  if (!fileId || !hash || !sig || !Number.isFinite(exp)) return null;
  if (!safeEqual(await hmac(env.RAW_URL_SECRET, `raw.${fileId}.${hash}.${exp}`), sig)) return null;
  if (exp < Date.now() / 1000) return null;
  return { fileId, hash, exp };
}

export async function rawUrlFor(env: Bindings, file: FileRow): Promise<RawUrlResponse> {
  const exp = rawExpiry();
  const token = await signRaw(env, file.id, file.hash, exp);
  const last =
    file.contentType === BUNDLE_CONTENT_TYPE ? 'index.html' : encodeURIComponent(file.name);
  const origin = env.USERCONTENT_ORIGIN.replace(/\/$/, '');
  return {
    url: `${origin}/raw/t/${token}/${last}`,
    expires_at: new Date(exp * 1000).toISOString(),
  };
}
