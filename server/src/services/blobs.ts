/** R2 layout: files/{id}/c/{sha256} (content) and files/{id}/assets/{sha256} (HTML bundle assets). */
import type { Bindings } from '../env.ts';

export const contentKey = (fileId: string, hash: string) => `files/${fileId}/c/${hash}`;
export const assetKey = (fileId: string, hash: string) => `files/${fileId}/assets/${hash}`;
export const fileSpace = (fileId: string) => `files/${fileId}/`;

/** Delete every object under a prefix (content and assets). */
export async function deletePrefix(env: Bindings, prefix: string): Promise<number> {
  let n = 0;
  let cursor: string | undefined;
  do {
    const page = await env.BUCKET.list({ prefix, cursor, limit: 1000 });
    const keys = page.objects.map((o) => o.key);
    if (keys.length) {
      await env.BUCKET.delete(keys);
      n += keys.length;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return n;
}

/** `hash → size` of the assets stored for a bundle file. */
export async function listAssets(env: Bindings, fileId: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const prefix = `files/${fileId}/assets/`;
  let cursor: string | undefined;
  do {
    const page = await env.BUCKET.list({ prefix, cursor, limit: 1000 });
    for (const o of page.objects) out.set(o.key.slice(prefix.length), o.size);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
}

/** Copy every blob of a file to another file id (the R2 binding has no copy). Returns the keys written. */
export async function copyFileBlobs(
  env: Bindings,
  fromId: string,
  toId: string,
  hash: string,
  isBundle: boolean,
): Promise<string[]> {
  const written: string[] = [];
  const copy = async (from: string, to: string) => {
    const obj = await env.BUCKET.get(from);
    if (!obj) return;
    await env.BUCKET.put(to, await obj.arrayBuffer());
    written.push(to);
  };
  await copy(contentKey(fromId, hash), contentKey(toId, hash));
  if (isBundle) {
    for (const h of (await listAssets(env, fromId)).keys())
      await copy(assetKey(fromId, h), assetKey(toId, h));
  }
  return written;
}

export async function deleteKeys(env: Bindings, keys: string[]): Promise<void> {
  for (let i = 0; i < keys.length; i += 1000)
    await env.BUCKET.delete(keys.slice(i, i + 1000)).catch(() => {});
}
