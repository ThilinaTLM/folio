import { describe, expect, it } from 'vitest';
import { blobLooksLikeText, looksLikeText, readText } from './textfile.ts';

const enc = (s: string) => new TextEncoder().encode(s);

describe('looksLikeText', () => {
  it('accepts UTF-8', () => expect(looksLikeText(enc('héllo\nwörld ✓'))).toBe(true));
  it('rejects NUL bytes', () => expect(looksLikeText(new Uint8Array([104, 0, 105]))).toBe(false));
  it('rejects invalid UTF-8', () =>
    expect(looksLikeText(new Uint8Array([0xff, 0xfe, 0x41]))).toBe(false));
  it('allows a character split at the 8 KB edge', () => {
    const b = enc('a'.repeat(8191) + '✓'); // the 3-byte ✓ is cut after its first byte
    expect(looksLikeText(b)).toBe(true);
  });
  it('sniffs blobs', async () => {
    expect(await blobLooksLikeText(new Blob([enc('plain')]))).toBe(true);
    expect(await blobLooksLikeText(new Blob([new Uint8Array([1, 2, 0, 3])]))).toBe(false);
  });
});

describe('readText', () => {
  it('reads whole small blobs and drops a BOM', async () => {
    expect(await readText(new Blob(['\ufeffabc']))).toEqual({ text: 'abc', cut: false });
  });
  it('cuts at the cap without a broken character', async () => {
    const r = await readText(new Blob([enc('ab✓cd')]), 4);
    expect(r.cut).toBe(true);
    expect(r.text).toBe('ab');
  });
});
