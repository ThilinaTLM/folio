import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api.ts';
import { Engine, type EngineDeps, type Reply } from './engine.ts';
import { file, folder, ROOT, sampleTree } from './fixtures.ts';
import type { Op, Snapshot } from './tree.ts';
import type { Item } from './types.ts';

const limits = { maxFileBytes: 100, maxBundleBytes: 1000, maxZipUploadBytes: 500 };

function setup(over: Partial<EngineDeps> = {}) {
  const sent: Op[] = [];
  const errors: { e: unknown; op: Op }[] = [];
  let server: Snapshot = { rev: 10, tree: sampleTree() };
  const deps: EngineDeps = {
    send: async (op) => {
      sent.push(op);
      return { rev: 11 };
    },
    fetchTree: vi.fn(async (known: number | null) => (known === server.rev ? 'unchanged' : server)),
    limits: () => limits,
    onError: (e, op) => errors.push({ e, op }),
    onChange: () => {},
    ...over,
  };
  const engine = new Engine(deps);
  engine.setSnapshot({ rev: 10, tree: sampleTree() });
  return { engine, deps, sent, errors, setServer: (s: Snapshot) => (server = s) };
}

const upsertReply = (rev: number | null, ...items: Item[]): Reply => ({
  rev,
  effect: { upsert: items },
});

describe('engine queue', () => {
  it('shows an op at once, sends it, then merges the entity at rev + 1 without a refetch', async () => {
    const { engine, deps } = setup({
      send: async (op) =>
        upsertReply(
          11,
          folder((op as Extract<Op, { type: 'createFolder' }>).id, ROOT, 'new', {
            updatedAt: 'server',
          }),
        ),
    });
    const r = engine.enqueue({ type: 'createFolder', id: 'd_NEW', parentId: ROOT, name: 'new' });
    expect(r.ok).toBe(true);
    expect(engine.view()!.folders.get('d_NEW')?.updatedAt).not.toBe('server'); // optimistic
    expect(engine.busy).toBe(true);
    await engine.whenIdle();
    expect(engine.busy).toBe(false);
    expect(engine.snapshot!.rev).toBe(11);
    expect(engine.snapshot!.tree.folders.get('d_NEW')?.updatedAt).toBe('server'); // merged entity
    expect(deps.fetchTree).not.toHaveBeenCalled();
  });

  it('sends ops one at a time, in order', async () => {
    const order: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { engine } = setup({
      send: async (op) => {
        order.push(`start ${op.type}`);
        if (op.type === 'createFolder') await gate;
        order.push(`end ${op.type}`);
        return { rev: op.type === 'createFolder' ? 11 : 12 };
      },
    });
    engine.enqueue({ type: 'createFolder', id: 'd_NEW', parentId: ROOT, name: 'new' });
    engine.enqueue({ type: 'pin', id: 'd_NEW', pinned: true }); // refers to an item the server has not confirmed yet
    expect(engine.view()!.folders.get('d_NEW')?.pinnedAt).toBeTruthy();
    await Promise.resolve();
    expect(order).toEqual(['start createFolder']);
    release();
    await engine.whenIdle();
    expect(order).toEqual(['start createFolder', 'end createFolder', 'start pin', 'end pin']);
    expect(engine.snapshot!.rev).toBe(12);
  });

  it('a gap in the revision keeps the reply but refetches', async () => {
    const { engine, deps, setServer } = setup({
      send: async () => ({ rev: 15, effect: { upsert: [file('f_A', 'd_DOCS', 'renamed.md')] } }),
    });
    setServer({ rev: 15, tree: sampleTree() });
    engine.enqueue({ type: 'rename', id: 'f_A', name: 'renamed.md' });
    await engine.whenIdle();
    await engine.revalidate();
    expect(deps.fetchTree).toHaveBeenCalledWith(10);
    expect(engine.snapshot!.rev).toBe(15);
  });

  it('a gap keeps the confirmed entity in the view while the refetch is in flight', async () => {
    let finish!: (s: Snapshot) => void;
    const { engine } = setup({
      send: async () => ({ rev: 13, effect: { upsert: [file('f_A', 'd_DOCS', 'renamed.md')] } }),
      fetchTree: () => new Promise((r) => (finish = r)),
    });
    engine.enqueue({ type: 'rename', id: 'f_A', name: 'renamed.md' });
    await engine.whenIdle();
    expect(engine.snapshot!.rev).toBe(10); // not advanced
    expect(engine.view()!.files.get('f_A')?.name).toBe('renamed.md');
    finish({ rev: 13, tree: sampleTree() });
  });

  it('a failed op is dropped, the view reverts, the error is reported and the tree is revalidated', async () => {
    const { engine, deps, errors } = setup({
      send: async () => {
        throw new ApiError('name_conflict', 'already exists');
      },
    });
    engine.enqueue({ type: 'createFolder', id: 'd_NEW', parentId: ROOT, name: 'new' });
    expect(engine.view()!.folders.has('d_NEW')).toBe(true);
    await engine.whenIdle();
    expect(engine.view()!.folders.has('d_NEW')).toBe(false);
    expect(errors).toHaveLength(1);
    expect((errors[0]!.e as ApiError).code).toBe('name_conflict');
    expect(deps.fetchTree).toHaveBeenCalled();
  });

  it('refuses locally with the server codes and queues nothing', () => {
    const { engine, sent } = setup();
    const r = engine.enqueue({ type: 'createFolder', id: 'd_NEW', parentId: ROOT, name: 'docs' });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error.code).toBe('name_conflict');
    expect(!r.ok && r.error.local).toBe(true);
    expect(engine.busy).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('a refetch does not lose ops in flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fresh = sampleTree();
    const { engine } = setup({
      send: async () => {
        await gate;
        return { rev: 12 };
      },
    });
    engine.enqueue({ type: 'pin', id: 'f_A', pinned: true });
    engine.setSnapshot({ rev: 11, tree: fresh }); // a revalidation landed meanwhile
    expect(engine.view()!.files.get('f_A')?.pinnedAt).toBeTruthy();
    release();
    await engine.whenIdle();
  });

  it('ignores a refetch older than what writes confirmed', async () => {
    const { engine, setServer } = setup({
      send: async () => ({ rev: 11, effect: { upsert: [folder('d_NEW', ROOT, 'new')] } }),
    });
    engine.enqueue({ type: 'createFolder', id: 'd_NEW', parentId: ROOT, name: 'new' });
    await engine.whenIdle();
    setServer({ rev: 10, tree: sampleTree() });
    await engine.revalidate();
    expect(engine.snapshot!.rev).toBe(11);
    expect(engine.snapshot!.tree.folders.has('d_NEW')).toBe(true);
  });

  it('a 304 keeps the snapshot', async () => {
    const { engine } = setup();
    const before = engine.snapshot;
    await engine.revalidate();
    expect(engine.snapshot).toBe(before);
  });

  it('tasks run in order with ops and report their errors to the caller', async () => {
    const order: string[] = [];
    const { engine, errors } = setup({
      send: async (op) => (order.push(op.type), { rev: 11 }),
    });
    engine.enqueue({ type: 'pin', id: 'f_A', pinned: true });
    const ok = engine.task(async () => (order.push('task'), { rev: 12, value: 42 }));
    const bad = engine.task(async () => {
      throw new ApiError('file_too_large', 'too big');
    });
    expect(await ok).toBe(42);
    await expect(bad).rejects.toMatchObject({ code: 'file_too_large' });
    expect(order).toEqual(['pin', 'task']);
    expect(errors).toHaveLength(0); // task errors go to the caller, not the toast
  });

  it('trashing captures the subtree and feeds the trash list; undo restores it', async () => {
    const { engine } = setup();
    engine.setTrash([]);
    const r = engine.enqueue({ type: 'trash', id: 'd_SUB' });
    expect(r.ok && r.op.type === 'trash' && r.op.captured?.map((i) => i.id)).toEqual([
      'd_SUB',
      'f_B',
    ]);
    expect(engine.view()!.folders.has('d_SUB')).toBe(false);
    expect(engine.trashView()!.map((e) => e.item.id)).toEqual(['d_SUB']);
    await engine.whenIdle();
    expect(engine.trashView()!.map((e) => e.item.id)).toEqual(['d_SUB']); // confirmed: now in the base list
    if (r.ok && r.op.type === 'trash')
      engine.enqueue({ type: 'restore', id: 'd_SUB', items: r.op.captured! });
    expect(engine.view()!.files.has('f_B')).toBe(true);
    expect(engine.trashView()).toEqual([]);
  });
});

describe('delete forever (trash)', () => {
  it('is an optimistic op: the entry leaves the trash list at once, the tree is untouched, and a failure brings it back', async () => {
    const entry = {
      item: { ...folder('d_GONE', ROOT, 'gone'), deletedAt: '2026-01-01T00:00:00.000Z' },
      originalPath: '/',
      count: 3,
    };
    const sent: Op[] = [];
    let fail = false;
    const { engine, errors } = setup({
      send: async (op) => {
        sent.push(op);
        if (fail) throw new ApiError('not_found', 'gone already');
        return { rev: 11 };
      },
    });
    engine.setTrash([entry]);
    const before = engine.view();
    engine.enqueue({ type: 'deleteForever', id: 'd_GONE' });
    expect(engine.trashView()).toEqual([]);
    expect(engine.view()).toBe(before);
    await engine.whenIdle();
    expect(sent.map((o) => o.type)).toEqual(['deleteForever']);
    expect(engine.trashView()).toEqual([]);

    engine.setTrash([entry]);
    fail = true;
    engine.enqueue({ type: 'deleteForever', id: 'd_GONE' });
    expect(engine.trashView()).toEqual([]);
    await engine.whenIdle();
    expect(errors).toHaveLength(1);
    // the base list still has it, so the view shows it again
    expect(engine.trashView()!.map((e) => e.item.id)).toEqual(['d_GONE']);
  });
});

describe('done (feedback waits for the server)', () => {
  it('resolves true once confirmed and false when the op fails', async () => {
    let fail = false;
    const { engine } = setup({
      send: async () => {
        if (fail) throw new ApiError('name_conflict', 'taken');
        return { rev: 11 };
      },
    });
    const a = engine.enqueue({ type: 'createFolder', id: 'd_A1', parentId: ROOT, name: 'a1' });
    expect(a.ok && (await a.done)).toBe(true);
    fail = true;
    const b = engine.enqueue({ type: 'createFolder', id: 'd_B1', parentId: ROOT, name: 'b1' });
    expect(b.ok && (await b.done)).toBe(false);
  });

  it('resolves false for ops still queued when the engine is cleared (sign-out)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { engine } = setup({ send: async () => (await gate, { rev: 11 }) });
    const a = engine.enqueue({ type: 'createFolder', id: 'd_A1', parentId: ROOT, name: 'a1' });
    engine.clear();
    expect(a.ok && (await a.done)).toBe(false);
    release();
  });
});
