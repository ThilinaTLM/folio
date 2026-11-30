import { describe, expect, it } from 'vitest';
import type { Folder, Id, Item } from '#lib/store/index.ts';
import {
  layoutGraph,
  MORE_AT,
  nodeBox,
  pathToFocus,
  type GraphLayout,
  type GraphLayoutKind,
} from './graph.ts';

const T = '2026-01-01T00:00:00Z';
const folder = (id: Id, parentId: Id | null, pinned = false): Folder => ({
  id,
  type: 'folder',
  name: id,
  parentId,
  createdAt: T,
  updatedAt: T,
  updatedBy: '',
  ...(pinned ? { pinnedAt: T } : {}),
});
const file = (id: Id, folderId: Id) =>
  ({
    id,
    type: 'file',
    name: id,
    folderId,
    createdAt: T,
    updatedAt: T,
    updatedBy: '',
  }) as unknown as Item;

/** root ── a ── b (focus) with `nFolders` folders and `nFiles` files in b, and 4 siblings of b. */
function world(nFolders: number, nFiles: number) {
  const items: Item[] = [folder('root', null), folder('a', 'root'), folder('b', 'a')];
  for (let i = 0; i < 4; i++) items.push(folder(`sib${i}`, 'a'));
  for (let i = 0; i < nFolders; i++) items.push(folder(`d${i}`, 'b', i === 0));
  for (let i = 0; i < nFiles; i++) items.push(file(`f${i}`, 'b'));
  for (let i = 0; i < 9; i++) items.push(file(`p${i}`, 'd1'));
  const parent = (i: Item) =>
    i.type === 'folder' ? i.parentId : (i as unknown as { folderId: Id }).folderId;
  const byId = new Map(items.map((i) => [i.id, i]));
  return {
    src: {
      rootId: 'root',
      children: (id: Id) => {
        const kids = items.filter((i) => parent(i) === id);
        return [
          ...kids.filter((k) => k.pinnedAt),
          ...kids.filter((k) => !k.pinnedAt && k.type === 'folder'),
          ...kids.filter((k) => !k.pinnedAt && k.type === 'file'),
        ];
      },
      ancestors: (f: Folder) => {
        const out: Folder[] = [];
        for (let c: Folder | undefined = f; c; c = byId.get(c.parentId ?? '') as Folder | undefined)
          out.unshift(c);
        return out;
      },
    },
    focus: byId.get('b') as Folder,
  };
}

function overlaps(g: GraphLayout) {
  const boxes = [
    ...g.nodes.map((n) => ({ id: n.item.id, ...nodeBox(g.kind, n, n.role === 'focus') })),
    ...g.more.map((m) => ({ id: 'more:' + m.parentId, ...nodeBox(g.kind, m) })),
    { id: 'ghost', ...nodeBox(g.kind, g.ghost) },
  ];
  const bad: string[] = [];
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (Math.abs(a.x - b.x) < a.hw + b.hw - 0.5 && Math.abs(a.y - b.y) < a.hh + b.hh - 0.5)
        bad.push(`${a.id}/${b.id}`);
    }
  return bad;
}

/** How many links pass over a node they don't connect (sampled along each curve). */
function crossings(g: GraphLayout) {
  let n = 0;
  for (const e of g.edges) {
    const nums = e.d.match(/-?[\d.]+/g)!.map(Number);
    const [x0, y0, x1, y1, x2, y2, x3, y3] = nums;
    const boxes = g.nodes
      .filter((m) => m.item.id !== e.from && m.item.id !== e.to)
      .map((m) => nodeBox(g.kind, m, m.role === 'focus'));
    const hit = boxes.some((b) =>
      Array.from({ length: 19 }, (_, i) => (i + 1) / 20).some((t) => {
        const u = 1 - t;
        const x = u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3;
        const y = u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3;
        return Math.abs(x - b.x) < b.hw && Math.abs(y - b.y) < b.hh;
      }),
    );
    if (hit) n++;
  }
  return n;
}

describe.each<GraphLayoutKind>(['radial', 'tree'])('%s layout', (kind) => {
  it.each([
    [0, 0],
    [2, 1],
    [5, 12],
    [17, 0],
    [12, 40],
    [30, 80],
  ])('never overlaps (%i folders, %i files)', (nf, nfi) => {
    const { src, focus } = world(nf, nfi);
    const g = layoutGraph(kind, src, focus, { expanded: new Set(nf > 1 ? ['d1'] : []) });
    expect(overlaps(g)).toEqual([]);
    expect(g.byId.get('b')?.role).toBe('focus');
    expect(g.byId.get('a')?.role).toBe('ancestor');
    expect(g.byId.get('root')?.role).toBe('ancestor');
  });

  it('folds a big folder into "+N more", and showAll lifts it', () => {
    const { src, focus } = world(10, 100);
    const g = layoutGraph(kind, src, focus, { expanded: new Set() });
    expect(g.nodes.filter((n) => n.parentId === 'b' && n.role === 'child')).toHaveLength(
      MORE_AT - 1,
    );
    expect(g.more).toEqual([expect.objectContaining({ parentId: 'b', count: 110 - MORE_AT + 1 })]);
    const all = layoutGraph(kind, src, focus, { expanded: new Set(), showAll: new Set(['b']) });
    expect(all.more).toEqual([]);
    expect(all.nodes.filter((n) => n.parentId === 'b' && n.role === 'child')).toHaveLength(110);
  });
});

describe('radial layout', () => {
  it('centres the focus, puts the parent on its left and folders inside the files', () => {
    const { src, focus } = world(6, 10);
    const g = layoutGraph('radial', src, focus, { expanded: new Set() });
    expect(g.byId.get('b')).toMatchObject({ x: 0, y: 0 });
    expect(g.byId.get('a')!.x).toBeLessThan(0);
    expect(g.byId.get('root')!.x).toBeLessThan(g.byId.get('a')!.x);
    const r = (id: Id) => Math.hypot(g.byId.get(id)!.x / 1.3, g.byId.get(id)!.y);
    const folders = [0, 1, 2, 3, 4, 5].map((i) => r(`d${i}`));
    const files = [...Array(10).keys()].map((i) => r(`f${i}`));
    expect(Math.max(...folders)).toBeLessThan(Math.min(...files));
  });

  it('fans a peek outward from its folder', () => {
    const { src, focus } = world(4, 0);
    const g = layoutGraph('radial', src, focus, { expanded: new Set(['d1']) });
    const d1 = g.byId.get('d1')!;
    for (let i = 0; i < 9; i++) {
      const p = g.byId.get(`p${i}`)!;
      expect(p.parentId).toBe('d1');
      // farther from the centre than its folder
      expect(Math.hypot(p.x, p.y)).toBeGreaterThan(Math.hypot(d1.x, d1.y));
    }
  });

  it('curves its links around the nodes', () => {
    const { src, focus } = world(9, 12);
    const g = layoutGraph('radial', src, focus, { expanded: new Set(['d1']) });
    expect(g.edges.every((e) => / C /.test(e.d))).toBe(true);
    // a dense two-ring folder: almost every link finds a clear way
    // a dense two-ring folder with a peek: most links find a clear way
    expect(crossings(g)).toBeLessThan(g.edges.length / 2);
  });

  it('lights the path from a node to the focus', () => {
    const { src, focus } = world(4, 0);
    const g = layoutGraph('radial', src, focus, { expanded: new Set(['d1']) });
    expect(pathToFocus(g, 'p3', 'b')).toEqual(new Set(['p3', 'd1', 'b']));
    expect(pathToFocus(g, 'sib1', 'b')).toEqual(new Set(['sib1', 'a', 'b']));
    expect(pathToFocus(g, 'root', 'b')).toEqual(new Set(['root', 'a', 'b']));
  });
});
