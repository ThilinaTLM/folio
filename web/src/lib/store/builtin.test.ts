import { describe, expect, it } from 'vitest';
import type { FolderDto } from '@folio/shared';
import { folderFromDto } from './map.ts';
import { applyOps, checkOp, type Op, type Tree } from './tree.ts';
import { file, folder, ROOT, sampleTree } from './fixtures.ts';
import type { Limits } from './types.ts';

const limits: Limits = { maxFileBytes: 100, maxBundleBytes: 1000, maxZipUploadBytes: 500 };
const at = '2026-02-02T00:00:00.000Z';
let n = 0;
const op = <T extends Omit<Op, 'opId' | 'at'>>(o: T) =>
  ({ ...o, opId: `b${++n}`, at }) as unknown as Op;

const dto = (extra: Partial<FolderDto> = {}): FolderDto => ({
  id: 'd_QS',
  parent_id: ROOT,
  name: 'Quick Shares',
  description: null,
  color: null,
  icon: '🔗',
  pinned_at: null,
  sort: null,
  created_at: at,
  updated_at: at,
  ...extra,
});

function treeWithQuickShares(): Tree {
  const t = sampleTree();
  const qs = folder('d_QS', ROOT, 'Quick Shares', { builtin: 'quick_shares' });
  return {
    ...t,
    folders: new Map([...t.folders, [qs.id, qs]]),
    files: new Map([...t.files, ['f_Q', file('f_Q', 'd_QS', 'q.md')]]),
  };
}

describe('builtin mapping', () => {
  it('maps builtin and treats a missing value as null', () => {
    expect(folderFromDto(dto({ builtin: 'quick_shares' })).builtin).toBe('quick_shares');
    expect(folderFromDto(dto({ builtin: null })).builtin).toBeNull();
    expect(folderFromDto(dto()).builtin).toBeNull();
  });
});

describe('builtin folder guards (same code as the server)', () => {
  const t = treeWithQuickShares();
  const check = (o: Parameters<typeof checkOp>[1]) => checkOp(t, o, limits);

  it('refuses rename, move, trash and copy of the folder', () => {
    for (const o of [
      { type: 'rename', id: 'd_QS', name: 'Other' },
      { type: 'move', id: 'd_QS', parentId: 'd_DOCS' },
      { type: 'trash', id: 'd_QS' },
      { type: 'copy', srcId: 'd_QS', id: 'd_N', parentId: 'd_DOCS', name: 'Quick Shares' },
    ] as const) {
      const e = check(o);
      expect(e?.code).toBe('builtin_folder');
      expect(e?.local).toBe(true);
    }
  });

  it('allows metadata, pinning and contents changes', () => {
    expect(check({ type: 'pin', id: 'd_QS', pinned: true })).toBeNull();
    expect(check({ type: 'meta', id: 'd_QS', patch: { color: 'blue', icon: '📎' } })).toBeNull();
    expect(check({ type: 'rename', id: 'f_Q', name: 'r.md' })).toBeNull();
    expect(check({ type: 'trash', id: 'f_Q' })).toBeNull();
  });

  it('allows moving items into and out of it', () => {
    expect(check({ type: 'move', id: 'f_A', parentId: 'd_QS' })).toBeNull();
    expect(check({ type: 'move', id: 'f_Q', parentId: 'd_DOCS' })).toBeNull();
    expect(
      check({ type: 'copy', srcId: 'f_A', id: 'f_N', parentId: 'd_QS', name: 'a.md' }),
    ).toBeNull();
  });

  it('a copy of a folder is never built in', () => {
    const t0 = sampleTree();
    const t2 = { ...t0, folders: new Map([...t0.folders, ['d_X', folder('d_X', ROOT, 'X')]]) };
    const view = applyOps(t2, [
      op({ type: 'copy', srcId: 'd_X', id: 'd_C', parentId: 'd_DOCS', name: 'X copy' }),
    ]);
    expect(view.folders.get('d_C')?.builtin).toBeNull();
  });
});
