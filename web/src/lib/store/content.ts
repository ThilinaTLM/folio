/**
 * File content cache: an in-memory LRU (about 50 MiB) keyed by content hash. Content is never persisted.
 * Reopening a file costs nothing while the tree's hash is cached, or a `304` when only the hash we last saw is known.
 */
import { ApiError } from './api.ts';
import { fetchContent } from './endpoints.ts';

export const CACHE_BYTES = 50 * 1024 * 1024;
export const PREFETCH_BYTES = 1024 * 1024;

export class LruBlobs {
  #map = new Map<string, Blob>();
  #bytes = 0;
  constructor(readonly max = CACHE_BYTES) {}
  get bytes() {
    return this.#bytes;
  }
  get size() {
    return this.#map.size;
  }
  has(key: string) {
    return this.#map.has(key);
  }
  get(key: string): Blob | undefined {
    const v = this.#map.get(key);
    if (v) {
      this.#map.delete(key);
      this.#map.set(key, v); // most recently used last
    }
    return v;
  }
  put(key: string, blob: Blob) {
    if (blob.size > this.max) return;
    const old = this.#map.get(key);
    if (old) this.#bytes -= old.size;
    this.#map.delete(key);
    this.#map.set(key, blob);
    this.#bytes += blob.size;
    for (const [k, v] of this.#map) {
      if (this.#bytes <= this.max) break;
      if (k === key) continue;
      this.#map.delete(k);
      this.#bytes -= v.size;
    }
  }
  clear() {
    this.#map.clear();
    this.#bytes = 0;
  }
}

export const blobs = new LruBlobs();
/** The hash we last saw for a file, for `If-None-Match`. */
const lastHash = new Map<string, string>();
const inflight = new Map<string, Promise<Blob>>();

export interface Source {
  /** `/api/files/:id` or `/api/public/:token/files/:id`. */
  base: string;
  anonymous?: boolean;
}

export const cacheKeyOf = (fileId: string) => fileId;

/** The content of a file: from the cache when `hash` (from the tree) is cached, else a conditional fetch. */
export async function loadBlob(src: Source, fileId: string, hash?: string): Promise<Blob> {
  if (hash) {
    const hit = blobs.get(hash);
    if (hit) return hit;
  }
  const key = `${src.base}@${hash ?? ''}`;
  const running = inflight.get(key);
  if (running) return running;
  const p = (async () => {
    const known = lastHash.get(fileId);
    const cached = known ? blobs.get(known) : undefined;
    const r = await fetchContent(src.base, cached ? known : undefined, src.anonymous);
    if (r.blob === null) {
      if (cached) return cached;
      throw new ApiError('unknown', 'Empty reply');
    }
    if (r.hash) {
      blobs.put(r.hash, r.blob);
      lastHash.set(fileId, r.hash);
    }
    return r.blob;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Remember what we just saved, so the next open needs no request. */
export function remember(fileId: string, hash: string, blob: Blob) {
  blobs.put(hash, blob);
  lastHash.set(fileId, hash);
}

export function clearContentCache() {
  blobs.clear();
  lastHash.clear();
  inflight.clear();
}
