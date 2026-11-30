/**
 * Keeps a short-lived signed URL (`/raw/t/<signed>/…`, user-content origin) usable while a window stays open.
 *
 * - It mints one on `start`.
 * - It mints a replacement shortly before the signature expires, but only *swaps it in* once the old one has lapsed and
 *   the window is looked at again (`visibilitychange`), or when a viewer reports a load error (`refresh`): swapping
 *   earlier would reload a running page or interrupt a video for nothing.
 * - `refresh` is rate limited, so a URL that is broken for another reason cannot start a loop.
 * Plain TypeScript (timers and an event target are injected) so it is unit tested without Svelte.
 */
export interface SignedUrl {
  url: string;
  /** When the signature stops working (ms since epoch). */
  expiresAt: number;
}

export interface SignerEnv {
  now(): number;
  /** `visibilitychange` source (the document). */
  visibility: {
    addEventListener(t: string, f: () => void): void;
    removeEventListener(t: string, f: () => void): void;
    visibilityState: string;
  };
}

/** Re-sign this long before the signature expires. */
export const REFRESH_AHEAD_MS = 60_000;
export const MIN_REFRESH_MS = 5_000;
const RETRY_AFTER_ERROR_MS = 30_000;

export class RawUrlSigner {
  #current: SignedUrl | undefined;
  #next: SignedUrl | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #minting = false;
  #force = false;
  #live = false;
  #lastRefresh = -Infinity;
  #onVisible = () => {
    const c = this.#current;
    if (this.env.visibility.visibilityState === 'visible' && c && this.env.now() >= c.expiresAt) {
      if (this.#next) this.#swap();
      else this.#mint(true);
    }
  };

  constructor(
    /** `fresh`: skip any cached URL (a viewer could not load the current one). */
    private mint: (fresh: boolean) => Promise<SignedUrl>,
    private on: { url(u: string): void; error(e: unknown | null): void },
    private env: SignerEnv = { now: () => Date.now(), visibility: document },
  ) {}

  start() {
    this.#live = true;
    this.env.visibility.addEventListener('visibilitychange', this.#onVisible);
    this.#mint(true);
  }

  stop() {
    this.#live = false;
    clearTimeout(this.#timer);
    this.env.visibility.removeEventListener('visibilitychange', this.#onVisible);
  }

  /** A viewer could not load the URL: use a fresh one now. */
  refresh() {
    if (this.env.now() - this.#lastRefresh < MIN_REFRESH_MS) return;
    this.#lastRefresh = this.env.now();
    this.#next = undefined;
    this.#mint(true, true);
  }

  #swap() {
    if (!this.#next) return;
    this.#current = this.#next;
    this.#next = undefined;
    this.on.url(this.#current.url);
    this.#schedule();
  }

  #mint(swapWhenDone: boolean, fresh = false) {
    if (this.#minting) {
      this.#force ||= swapWhenDone;
      return;
    }
    this.#minting = true;
    this.mint(fresh)
      .then((s) => {
        if (!this.#live) return;
        this.on.error(null);
        this.#next = s;
        if (swapWhenDone || this.#force || !this.#current) this.#swap();
      })
      .catch((e) => {
        if (!this.#live) return;
        this.on.error(e);
        this.#timer = setTimeout(() => this.#mint(!this.#current), RETRY_AFTER_ERROR_MS);
      })
      .finally(() => {
        this.#minting = false;
        this.#force = false;
      });
  }

  #schedule() {
    clearTimeout(this.#timer);
    const c = this.#current;
    if (!c) return;
    const wait = Math.max(MIN_REFRESH_MS, c.expiresAt - this.env.now() - REFRESH_AHEAD_MS);
    this.#timer = setTimeout(() => this.#mint(false), Math.min(wait, 2 ** 31 - 1));
  }
}

/** A cached URL is handed out only while it has at least this long left (more than the signer's refresh lead). */
export const CACHE_MIN_LIFE_MS = 2 * REFRESH_AHEAD_MS;
const CACHE_ENTRIES = 200;

/**
 * Signed URLs already minted, keyed by file source and content hash, so reopening a file (or a Markdown image) reuses
 * the URL instead of asking for a new one. The same URL is also what lets the browser cache answer the content: the
 * server keeps one URL per content for a few minutes and marks it `immutable` until it expires.
 * Never persisted; cleared on sign-out.
 */
export class RawUrlCache {
  #map = new Map<string, { p: Promise<SignedUrl>; value?: SignedUrl }>();
  constructor(private now: () => number = () => Date.now()) {}

  get(key: string, mint: () => Promise<SignedUrl>, fresh = false): Promise<SignedUrl> {
    const hit = this.#map.get(key);
    if (hit && !fresh && (!hit.value || hit.value.expiresAt - this.now() > CACHE_MIN_LIFE_MS))
      return hit.p;
    const entry: { p: Promise<SignedUrl>; value?: SignedUrl } = {
      p: mint().then(
        (v) => ((entry.value = v), v),
        (e) => {
          if (this.#map.get(key) === entry) this.#map.delete(key);
          throw e;
        },
      ),
    };
    this.#map.delete(key);
    this.#map.set(key, entry);
    this.#prune();
    return entry.p;
  }

  clear() {
    this.#map.clear();
  }

  #prune() {
    const now = this.now();
    for (const [k, e] of this.#map) if (e.value && e.value.expiresAt <= now) this.#map.delete(k);
    while (this.#map.size > CACHE_ENTRIES) this.#map.delete(this.#map.keys().next().value!);
  }
}

/** The app's one cache (the signed-in store and share pages). */
export const rawUrls = new RawUrlCache();
