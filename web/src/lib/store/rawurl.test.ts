import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CACHE_MIN_LIFE_MS, RawUrlCache, RawUrlSigner } from './rawurl.ts';

class Doc extends EventTarget {
  visibilityState = 'visible';
}

describe('RawUrlSigner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  function setup(ttlMs = 600_000) {
    let n = 0;
    const mint = vi.fn(async (_fresh: boolean) => ({
      url: `https://usercontent.test/raw/${++n}/index.html`,
      expiresAt: Date.now() + ttlMs,
    }));
    const urls: string[] = [];
    const errors: unknown[] = [];
    const doc = new Doc();
    const signer = new RawUrlSigner(
      mint,
      { url: (u) => urls.push(u), error: (e) => errors.push(e) },
      { now: () => Date.now(), visibility: doc as never },
    );
    signer.start();
    return { mint, urls, errors, doc, signer };
  }
  const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  it('mints when started', async () => {
    const { mint, urls, signer } = setup();
    await tick();
    expect(urls).toEqual(['https://usercontent.test/raw/1/index.html']);
    expect(mint).toHaveBeenCalledTimes(1);
    signer.stop();
  });

  it('mints a replacement 60 s before the signature expires, without swapping a page that is in use', async () => {
    const { mint, urls, signer } = setup(600_000);
    await tick();
    await tick(600_000 - 60_000 + 1000);
    expect(mint).toHaveBeenCalledTimes(2);
    expect(urls).toHaveLength(1); // no reload of a running page
    signer.stop();
  });

  it('swaps in the fresh URL when the window is looked at after the old one lapsed', async () => {
    const { urls, doc, signer } = setup(600_000);
    await tick();
    await tick(560_000); // the replacement is minted
    doc.dispatchEvent(new Event('visibilitychange')); // looked at, but the old URL still works
    await tick();
    expect(urls).toHaveLength(1);
    await tick(60_000); // lapsed
    doc.dispatchEvent(new Event('visibilitychange'));
    await tick();
    expect(urls.at(-1)).toBe('https://usercontent.test/raw/2/index.html');
    signer.stop();
  });

  it('refresh() (a viewer reporting a load error) swaps in a new URL at once, but never in a loop', async () => {
    const { mint, urls, signer } = setup();
    await tick(6_000);
    signer.refresh();
    await tick();
    expect(urls.at(-1)).toBe('https://usercontent.test/raw/2/index.html');
    signer.refresh(); // right away again: ignored
    await tick();
    expect(mint).toHaveBeenCalledTimes(2);
    await tick(6_000);
    signer.refresh();
    await tick();
    expect(mint).toHaveBeenCalledTimes(3);
    expect(mint.mock.calls.map((c) => c[0])).toEqual([false, true, true]); // refresh asks for a fresh one
    signer.stop();
  });

  it('reports a failed mint and tries again later', async () => {
    let calls = 0;
    const urls: string[] = [];
    const errors: unknown[] = [];
    const signer = new RawUrlSigner(
      async () => {
        if (++calls === 1) throw new Error('offline');
        return { url: 'https://usercontent.test/raw/ok', expiresAt: Date.now() + 600_000 };
      },
      { url: (u) => urls.push(u), error: (e) => errors.push(e) },
      { now: () => Date.now(), visibility: new Doc() as never },
    );
    signer.start();
    await tick();
    expect(errors.at(-1)).toBeInstanceOf(Error);
    expect(urls).toEqual([]);
    await tick(30_000);
    expect(urls).toEqual(['https://usercontent.test/raw/ok']);
    expect(errors.at(-1)).toBeNull();
    signer.stop();
  });

  it('stops: no more timers or listeners', async () => {
    const { mint, signer } = setup(70_000);
    await tick();
    signer.stop();
    await tick(10 * 60_000);
    expect(mint).toHaveBeenCalledTimes(1);
  });
});

describe('RawUrlCache', () => {
  let now = 0;
  const cache = () => new RawUrlCache(() => now);
  const minter = (ttlMs = 600_000) => {
    let n = 0;
    return vi.fn(async () => ({ url: `u${++n}`, expiresAt: now + ttlMs }));
  };

  it('reuses a URL for the same key while it has more than the minimum life left', async () => {
    now = 0;
    const c = cache();
    const mint = minter();
    expect((await c.get('a@h1', mint)).url).toBe('u1');
    now = 600_000 - CACHE_MIN_LIFE_MS - 1;
    expect((await c.get('a@h1', mint)).url).toBe('u1');
    now = 600_000 - CACHE_MIN_LIFE_MS;
    expect((await c.get('a@h1', mint)).url).toBe('u2');
    expect((await c.get('a@h2', mint)).url).toBe('u3'); // new content, new URL
    expect(mint).toHaveBeenCalledTimes(3);
  });

  it('shares an in-flight mint, honours fresh, and forgets failures', async () => {
    now = 0;
    const c = cache();
    const mint = minter();
    const [x, y] = await Promise.all([c.get('k', mint), c.get('k', mint)]);
    expect(x).toBe(y);
    expect((await c.get('k', mint, true)).url).toBe('u2');
    const c2 = cache();
    await expect(c2.get('k', () => Promise.reject(new Error('no')))).rejects.toThrow('no');
    expect((await c2.get('k', mint)).url).toBe('u3');
    c2.clear();
    expect((await c2.get('k', mint)).url).toBe('u4');
  });
});
