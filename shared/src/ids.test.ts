import { describe, expect, it } from 'vitest';
import { FileIdSchema, FolderIdSchema, ID_PREFIXES, idPrefix, isId, newId, ulid } from './ids.ts';

describe('ids', () => {
  it('generates prefixed 26-char ULIDs', () => {
    for (const p of ID_PREFIXES) {
      const id = newId(p);
      expect(id).toMatch(new RegExp(`^${p}_[0-9A-HJKMNP-TV-Z]{26}$`));
      expect(isId(p, id)).toBe(true);
      expect(idPrefix(id)).toBe(p);
    }
  });
  it('sorts by time and is monotonic within a ms', () => {
    const a = ulid(1_700_000_000_000);
    const b = ulid(1_700_000_000_000);
    const c = ulid(1_700_000_000_001);
    expect(a < b).toBe(true);
    expect(b < c).toBe(true);
  });
  it('rejects wrong prefixes and malformed ids', () => {
    const f = newId('f');
    expect(isId('d', f)).toBe(false);
    expect(isId('f', f.toLowerCase())).toBe(false);
    expect(isId('f', 'f_short')).toBe(false);
    expect(isId('f', 42)).toBe(false);
    expect(FileIdSchema.safeParse(f).success).toBe(true);
    expect(FolderIdSchema.safeParse(f).success).toBe(false);
  });
});
