import { describe, expect, it } from 'vitest';
import {
  applyOps,
  applyTrash,
  checkOp,
  mergeEffect,
  reconcileRev,
  childrenIndex,
  pathOfIn,
  type Op,
} from './tree.ts';
import { file, folder, ROOT, sampleTree } from './fixtures.ts';
import type { Limits } from './types.ts';

const limits: Limits = { maxFileBytes: 100, maxBundleBytes: 1000, maxZipUploadBytes: 500 };
const at = '2026-02-02T00:00:00.000Z';
let n = 0;
const op = <T extends Omit<Op, 'opId' | 'at'>>(o: T) =>
  ({ ...o, opId: `o${++n}`, at }) as unknown as Op;

describe('apply / rollback', () => {
  it('returns the snapshot itself when nothing is pending', () => {
    const t = sampleTree();
    expect(applyOps(t, [])).toBe(t);
  });

  it('shows pending ops on top of the snapshot without touching it', () => {
    const t = sampleTree();
    const create = op({ type: 'createFolder', id: 'd_NEW', parentId: 'd_PICS', name: 'raw' });
    const rename = op({ type: 'rename', id: 'f_A', name: 'z.md' });
    const view = applyOps(t, [create, rename]);
    expect(view.folders.get('d_NEW')?.name).toBe('raw');
    expect(view.files.get('f_A')?.name).toBe('z.md');
    expect(pathOfIn(view, view.folders.get('d_NEW')!)).toBe('/pics/raw');
    expect(t.folders.has('d_NEW')).toBe(false);
    expect(t.files.get('f_A')?.name).toBe('a.md');
  });

  it('rolling back an op is dropping it from the list', () => {
    const t = sampleTree();
    const ops = [
      op({ type: 'createFolder', id: 'd_NEW', parentId: ROOT, name: 'x' }),
      op({ type: 'move', id: 'f_A', parentId: 'd_NEW' }),
    ];
    expect(applyOps(t, ops).files.get('f_A')?.folderId).toBe('d_NEW');
    const view = applyOps(
      t,
      ops.filter((o) => o !== ops[1]),
    );
    expect(view.files.get('f_A')?.folderId).toBe('d_DOCS');
    expect(view.folders.has('d_NEW')).toBe(true);
  });

  it('trash removes the subtree and its shares; restore brings the captured items back', () => {
    const t = {
      ...sampleTree(),
      shares: [
        { id: 's_1', targetType: 'file' as const, targetId: 'f_B', permission: 'view' as const },
      ],
    };
    const captured = [t.folders.get('d_SUB')!, t.files.get('f_B')!];
    const trashed = applyOps(t, [op({ type: 'trash', id: 'd_SUB', captured })]);
    expect(trashed.folders.has('d_SUB')).toBe(false);
    expect(trashed.files.has('f_B')).toBe(false);
    expect(trashed.shares).toEqual([]);
    const back = applyOps(t, [
      op({ type: 'trash', id: 'd_SUB', captured }),
      op({ type: 'restore', id: 'd_SUB', items: captured }),
    ]);
    expect(back.folders.has('d_SUB')).toBe(true);
    expect(back.files.get('f_B')?.folderId).toBe('d_SUB');
  });

  it('copy shows the whole subtree under temporary ids', () => {
    const t = sampleTree();
    const view = applyOps(t, [
      op({ type: 'copy', srcId: 'd_DOCS', id: 'd_COPY', parentId: ROOT, name: 'docs copy' }),
    ]);
    const kids = childrenIndex(view);
    expect(view.folders.get('d_COPY')?.name).toBe('docs copy');
    expect(
      kids
        .get('d_COPY')
        ?.map((i) => i.name)
        .sort(),
    ).toEqual(['a.md', 'sub']);
    expect(view.folders.size).toBe(t.folders.size + 2);
    expect(view.files.size).toBe(t.files.size + 2);
  });

  it('pin and folder metadata', () => {
    const view = applyOps(sampleTree(), [
      op({ type: 'pin', id: 'f_A', pinned: true }),
      op({ type: 'meta', id: 'd_DOCS', patch: { color: 'red', icon: '📚' } }),
    ]);
    expect(view.files.get('f_A')?.pinnedAt).toBe(at);
    expect(view.folders.get('d_DOCS')).toMatchObject({ color: 'red', icon: '📚' });
  });

  it('the trash list follows pending ops', () => {
    const t = sampleTree();
    const captured = [t.files.get('f_A')!];
    const base = [
      { item: { ...file('f_OLD', ROOT, 'old.md'), deletedAt: at }, originalPath: '/', count: 1 },
    ];
    const list = applyTrash(base, [
      op({ type: 'trash', id: 'f_A', captured, originalPath: '/docs/a.md' }),
    ]);
    expect(list.map((e) => e.item.id)).toEqual(['f_A', 'f_OLD']);
    expect(list[0]!.originalPath).toBe('/docs');
    expect(
      applyTrash(list, [op({ type: 'restore', id: 'f_A', items: captured })]).map((e) => e.item.id),
    ).toEqual(['f_OLD']);
    expect(applyTrash(list, [op({ type: 'emptyTrash' })])).toEqual([]);
  });
});

describe('local checks (same codes as the server)', () => {
  const t = sampleTree();
  const code = (o: Parameters<typeof checkOp>[1]) => checkOp(t, o, limits)?.code ?? null;

  it('name clash is case sensitive', () => {
    expect(code({ type: 'createFolder', id: 'd_X', parentId: 'd_DOCS', name: 'sub' })).toBe(
      'name_conflict',
    );
    expect(code({ type: 'createFolder', id: 'd_X', parentId: 'd_DOCS', name: 'Sub' })).toBeNull();
    expect(code({ type: 'rename', id: 'd_PICS', name: 'docs' })).toBe('name_conflict');
    expect(code({ type: 'rename', id: 'd_PICS', name: 'pics' })).toBeNull();
    expect(code({ type: 'move', id: 'f_B', parentId: 'd_SUB' })).toBeNull();
    expect(code({ type: 'copy', srcId: 'f_A', id: 'f_N', parentId: 'd_DOCS', name: 'a.md' })).toBe(
      'name_conflict',
    );
  });

  it('invalid names', () => {
    expect(code({ type: 'createFolder', id: 'd_X', parentId: ROOT, name: 'a/b' })).toBe(
      'invalid_name',
    );
    expect(code({ type: 'createFolder', id: 'd_X', parentId: ROOT, name: '..' })).toBe(
      'invalid_name',
    );
    expect(code({ type: 'rename', id: 'f_A', name: ' ' })).toBe('invalid_name');
  });

  it('a rename must keep the kind', () => {
    expect(code({ type: 'rename', id: 'f_A', name: 'a.csv' })).toBe('kind_mismatch');
    expect(code({ type: 'rename', id: 'f_A', name: 'a2.md' })).toBeNull();
  });

  it('cycles', () => {
    expect(code({ type: 'move', id: 'd_DOCS', parentId: 'd_SUB' })).toBe('cycle');
    expect(code({ type: 'move', id: 'd_DOCS', parentId: 'd_DOCS' })).toBe('cycle');
    expect(
      code({ type: 'copy', srcId: 'd_DOCS', id: 'd_C', parentId: 'd_SUB', name: 'docs copy' }),
    ).toBe('cycle');
    expect(code({ type: 'move', id: 'd_SUB', parentId: ROOT })).toBeNull();
  });

  it('size limit names the limit and the size', () => {
    const e = checkOp(
      t,
      {
        type: 'createFile',
        id: 'f_N',
        folderId: ROOT,
        name: 'big.bin',
        kind: 'file',
        contentType: 'x',
        size: 101,
        content: '',
      },
      limits,
    )!;
    expect(e.code).toBe('file_too_large');
    expect(e.details).toEqual({ limit: 100, size: 101 });
    expect(e.local).toBe(true);
    expect(
      checkOp(
        t,
        {
          type: 'createFile',
          id: 'f_N',
          folderId: ROOT,
          name: 'ok.bin',
          kind: 'file',
          contentType: 'x',
          size: 100,
          content: '',
        },
        limits,
      ),
    ).toBeNull();
  });

  it('missing things', () => {
    expect(code({ type: 'rename', id: 'f_NOPE', name: 'x' })).toBe('not_found');
    expect(code({ type: 'createFolder', id: 'd_X', parentId: 'd_NOPE', name: 'x' })).toBe(
      'not_found',
    );
    expect(code({ type: 'trash', id: ROOT })).toBe('bad_request');
  });

  it('checks see earlier pending ops (they run against the view)', () => {
    const view = applyOps(t, [
      op({ type: 'createFolder', id: 'd_NEW', parentId: ROOT, name: 'new' }),
    ]);
    expect(
      checkOp(view, { type: 'createFolder', id: 'd_N2', parentId: ROOT, name: 'new' }, limits)
        ?.code,
    ).toBe('name_conflict');
    expect(
      checkOp(view, { type: 'createFolder', id: 'd_N2', parentId: 'd_NEW', name: 'inner' }, limits),
    ).toBeNull();
  });
});

describe('merging a reply', () => {
  it('upserts and removes (with subtree)', () => {
    const t = sampleTree();
    const merged = mergeEffect(t, {
      upsert: [folder('d_NEW', ROOT, 'new'), file('f_A', 'd_DOCS', 'renamed.md')],
      remove: ['d_SUB'],
    });
    expect(merged.folders.has('d_NEW')).toBe(true);
    expect(merged.files.get('f_A')?.name).toBe('renamed.md');
    expect(merged.folders.has('d_SUB')).toBe(false);
    expect(merged.files.has('f_B')).toBe(false);
    expect(t.folders.has('d_NEW')).toBe(false);
  });

  it('shares', () => {
    const t = sampleTree();
    const s = {
      id: 's_1',
      targetType: 'file' as const,
      targetId: 'f_A',
      permission: 'view' as const,
    };
    const withShare = mergeEffect(t, { shares: { upsert: [s] } });
    expect(withShare.shares).toEqual([s]);
    expect(mergeEffect(withShare, { shares: { remove: ['s_1'] } }).shares).toEqual([]);
  });
});

describe('revision handling', () => {
  it('exactly +1 advances', () => expect(reconcileRev(5, 6)).toBe('advance'));
  it('the same rev or none changes nothing', () => {
    expect(reconcileRev(5, 5)).toBe('same');
    expect(reconcileRev(5, null)).toBe('same');
  });
  it('any gap means refetch', () => {
    expect(reconcileRev(5, 7)).toBe('gap');
    expect(reconcileRev(5, 4)).toBe('gap');
  });
});
