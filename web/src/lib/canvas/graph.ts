/**
 * Folder graph layout: the folder you're in (the focus) as a node, linked left to its ancestors and its
 * sibling folders, and right to its children. Expanded child folders open their own children one column
 * further right (peek without travelling). Columns are depths from the root, so travelling into a child
 * keeps every surviving node where it was: only the camera moves.
 *
 *   root ── projects ─┬─ (sibling)
 *                     ├─ ACME ─┬─ q3-review.md
 *                     │        ├─ images ─┬─ logo.png   (expanded)
 *                     └─ (sibling)        └─ …
 *
 * Coordinates are node centres in world pixels.
 */
import type { Folder, Id, Item } from '#lib/store/index.ts';

export type NodeRole = 'ancestor' | 'sibling' | 'focus' | 'child';

export interface GraphNode {
  item: Item;
  role: NodeRole;
  depth: number;
  x: number;
  y: number;
  /** Folder whose edge leads here (null for the root). */
  parentId: Id | null;
}
export interface GraphEdge {
  from: Id;
  to: Id;
  role: NodeRole;
}
export interface GraphSource {
  rootId: Id;
  /** Children in display order (pinned, folders, files). */
  children: (folderId: Id) => Item[];
  ancestors: (folder: Folder) => Folder[];
}

export const NODE_W = 192;
export const NODE_H = 36;
export const FOCUS_H = 40;
const COL = NODE_W + 80;
const ROW = NODE_H + 8;
const GROUP_GAP = 12;
/** Sibling folders shown on each side of the focus. */
const SIBLINGS = 3;

export function layoutGraph(src: GraphSource, focus: Folder, expanded: ReadonlySet<Id>) {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const chain = src.ancestors(focus); // root … focus
  const depth = chain.length - 1;
  const xAt = (d: number) => d * COL;

  // Children (and expanded descendants): a tidy tree, leaves stacked on one cursor.
  let cursor = 0;
  const seen = new Set<Id>([focus.id]);
  function place(item: Item, d: number, parentId: Id): number {
    seen.add(item.id);
    const kids =
      item.type === 'folder' && expanded.has(item.id)
        ? src.children(item.id).filter((k) => !seen.has(k.id))
        : [];
    let y: number;
    if (kids.length) {
      if (cursor > 0) cursor += GROUP_GAP;
      const ys = kids.map((k) => place(k, d + 1, item.id));
      y = (ys[0] + ys[ys.length - 1]) / 2;
      cursor += GROUP_GAP;
    } else {
      y = cursor;
      cursor += ROW;
    }
    nodes.push({ item, role: 'child', depth: d, x: xAt(d), y, parentId });
    edges.push({ from: parentId, to: item.id, role: 'child' });
    return y;
  }
  const kids = src.children(focus.id);
  const ys = kids.map((k) => place(k, depth + 1, focus.id));
  const fy = ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : 0;
  nodes.push({
    item: focus,
    role: 'focus',
    depth,
    x: xAt(depth),
    y: fy,
    parentId: chain.at(-2)?.id ?? null,
  });

  // Ancestors on one line with the focus.
  chain.slice(0, -1).forEach((a, i) => {
    nodes.push({
      item: a,
      role: 'ancestor',
      depth: i,
      x: xAt(i),
      y: fy,
      parentId: chain[i - 1]?.id ?? null,
    });
    edges.push({ from: a.id, to: chain[i + 1].id, role: 'ancestor' });
  });

  // A few sibling folders above and below the focus, so you can step sideways.
  const parent = chain.at(-2);
  if (parent) {
    const folders = src.children(parent.id).filter((s) => s.type === 'folder');
    const at = folders.findIndex((s) => s.id === focus.id);
    const above = folders.slice(Math.max(0, at - SIBLINGS), at).reverse();
    const below = folders.slice(at + 1, at + 1 + SIBLINGS);
    const clear = FOCUS_H / 2 + ROW / 2 + GROUP_GAP;
    above.forEach((s, i) => {
      nodes.push({
        item: s,
        role: 'sibling',
        depth,
        x: xAt(depth),
        y: fy - clear - i * ROW,
        parentId: parent.id,
      });
      edges.push({ from: parent.id, to: s.id, role: 'sibling' });
    });
    below.forEach((s, i) => {
      nodes.push({
        item: s,
        role: 'sibling',
        depth,
        x: xAt(depth),
        y: fy + clear + i * ROW,
        parentId: parent.id,
      });
      edges.push({ from: parent.id, to: s.id, role: 'sibling' });
    });
  }

  const byId = new Map(nodes.map((n) => [n.item.id, n]));
  const xs = nodes.map((n) => n.x);
  const yy = nodes.map((n) => n.y);
  const bounds = {
    minX: Math.min(...xs) - NODE_W / 2,
    maxX: Math.max(...xs) + NODE_W / 2,
    minY: Math.min(...yy) - FOCUS_H / 2,
    maxY: Math.max(...yy) + FOCUS_H / 2,
  };
  return { nodes, edges, byId, bounds, focusDepth: depth };
}

/** A smooth left-to-right link between two node centres. */
export function edgePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const x1 = a.x + NODE_W / 2;
  const x2 = b.x - NODE_W / 2;
  const mid = (x1 + x2) / 2;
  return `M ${x1} ${a.y} C ${mid} ${a.y}, ${mid} ${b.y}, ${x2} ${b.y}`;
}
