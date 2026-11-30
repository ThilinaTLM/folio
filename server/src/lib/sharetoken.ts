/**
 * Share tokens are looked up by SHA-256 (`shares.token_hash`) and also stored encrypted (`shares.token_enc`) so the
 * owner can copy the link again (docs/architecture/security.md). AES-256-GCM, key = SHA-256 of `SHARE_TOKEN_KEY`,
 * the share id as additional data so a ciphertext cannot be moved to another row. Format: `v1.<iv>.<ciphertext>`.
 * Without the secret, or with a rotated one, links still work (lookup uses the hash); only showing them stops.
 */
import { SHARE_PATH_PREFIX } from '@folio/shared';
import type { Bindings } from '../env.ts';
import { b64urlDecode, b64urlEncode, randomBytes } from './util.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();
const keys = new Map<string, Promise<CryptoKey>>();

function keyFor(secret: string): Promise<CryptoKey> {
  let k = keys.get(secret);
  if (!k) {
    k = crypto.subtle
      .digest('SHA-256', enc.encode(secret))
      .then((raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));
    keys.set(secret, k);
  }
  return k;
}

/** Encrypts a share token for storage, or `null` when the server has no `SHARE_TOKEN_KEY`. */
export async function sealShareToken(
  env: Pick<Bindings, 'SHARE_TOKEN_KEY'>,
  shareId: string,
  token: string,
): Promise<string | null> {
  if (!env.SHARE_TOKEN_KEY) return null;
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: enc.encode(shareId) },
    await keyFor(env.SHARE_TOKEN_KEY),
    enc.encode(token),
  );
  return `v1.${b64urlEncode(iv)}.${b64urlEncode(new Uint8Array(ct))}`;
}

/** Decrypts a stored token; `null` for missing data, an unknown format, a missing or rotated key. */
export async function openShareToken(
  env: Pick<Bindings, 'SHARE_TOKEN_KEY'>,
  shareId: string,
  sealed: string | null,
): Promise<string | null> {
  if (!sealed || !env.SHARE_TOKEN_KEY) return null;
  const [v, iv, ct] = sealed.split('.');
  if (v !== 'v1' || !iv || !ct) return null;
  try {
    const pt = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: b64urlDecode(iv) as BufferSource,
        additionalData: enc.encode(shareId),
      },
      await keyFor(env.SHARE_TOKEN_KEY),
      b64urlDecode(ct) as BufferSource,
    );
    return dec.decode(pt);
  } catch {
    return null;
  }
}

export const shareUrl = (env: Pick<Bindings, 'APP_ORIGIN'>, token: string) =>
  `${env.APP_ORIGIN.replace(/\/$/, '')}${SHARE_PATH_PREFIX}${token}`;
