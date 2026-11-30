/**
 * Folder graph layouts. Both take the folder you're in (the focus), its ancestors, a few sibling folders and its
 * children, plus the folders you peeked into, and return positioned nodes and edges. Coordinates are node centres
 * in world pixels.
 *
 * **Radial** (the default): the focus sits at the origin, its children ring it clockwise from the top left. Past a
 * handful of items, folders (and pinned items) take the inner ring and files an outer one; a ring that runs out of
 * room spills into the next. The parent sits left of the centre with the sibling folders stacked above and below
 * it, the rest of the path continues left. A peeked folder fans its children outward, away from the centre.
 * Placement is collision-checked, so nothing overlaps however the rings fill.
 *
 *            sibling
 *   root ── PARENT ── ( FOCUS ) ── child, child, child … all around
 *            sibling
 *
 * **Tree**: columns are depths from the root, ancestors on one line, children (and peeked descendants) to the right.
 * Travelling into a child keeps every surviving node where it was: only the camera moves.
 *
 * Big folders show their first items and a "+N more" node (`more`); `showAll` lifts the cap for a folder.
 */
import type { Folder, Id, Item } from '#lib/store/index.ts';

export type GraphLayoutKind = 'radial' | 'tree';
export type NodeRole = 'ancestor' | 'sibling' | 'focus' | 'child';

export interface GraphNode {
  item: Item;
  role: NodeRole;
  depth: number;
  x: number;
  y: number;
  /** Folder whose edge leads here (null for the root). */
  parentId: Id | null;
  /** Reading order among the nodes that share `parentId` (↑ ↓ walk it). */
  order: number;
  /** The node's outer end, away from its parent: where its count bubble sits. */
  side: 'left' | 'right';
}
export interface GraphEdge {
  from: Id;
  to: Id;
  role: NodeRole;
  /** SVG path data. Always `M … C …`, so a layout switch can animate it. */
  d: string;
  /** Crosses an inner ring (radial): drawn quieter. */
  far?: boolean;
}
/** "+N more": the rest of a big folder, behind one node. */
export interface MoreNode {
  parentId: Id;
  count: number;
  x: number;
  y: number;
}
export interface GraphSource {
  rootId: Id;
  /** Children in display order (pinned, folders, files). */
  children: (folderId: Id) => Item[];
  ancestors: (folder: Folder) => Folder[];
}
export interface LayoutOptions {
  /** Folders peeked into (their children are shown). */
  expanded: ReadonlySet<Id>;
  /** Folders whose "+N more" was opened. */
  showAll?: ReadonlySet<Id>;
}
export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}
export interface GraphLayout {
  kind: GraphLayoutKind;
  nodes: GraphNode[];
  edges: GraphEdge[];
  byId: Map<Id, GraphNode>;
  /** Everything. */
  bounds: Bounds;
  /** What the camera frames on arrival: the focus, its parent, its children and peeks (not the far ancestors). */
  frame: Bounds;
  focusDepth: number;
  /** Where the "new" node goes: after the focus's last child. */
  ghost: { x: number; y: number };
  more: MoreNode[];
}

/**
 * A node is an icon tile (folders rounded squares, files circles) with its name: below it on a ring, beside it in
 * the tree. Node coordinates are the tile's centre in the radial layout, the row's centre in the tree.
 */
export interface NodeMetrics {
  /** Node width (the name's room). */
  w: number;
  /** Tree: row height. Radial: tile plus name. */
  h: number;
  tile: number;
  icon: 20 | 24;
  focusW: number;
  focusH: number;
  focusTile: number;
  focusIcon: 24 | 32;
}
export const NODE_W = 192;
export const NODE_H = 36;
export const FOCUS_H = 40;
export const METRICS: Record<GraphLayoutKind, NodeMetrics> = {
  tree: {
    w: NODE_W,
    h: NODE_H,
    tile: 32,
    icon: 20,
    focusW: NODE_W,
    focusH: FOCUS_H,
    focusTile: 40,
    focusIcon: 24,
  },
  // the name takes up to two lines under the tile
  radial: {
    w: 116,
    h: 48 + 4 + 34,
    tile: 48,
    icon: 24,
    focusW: 148,
    focusH: 64 + 4 + 36,
    focusTile: 64,
    focusIcon: 32,
  },
};
/** A folder shows this many items (the last slot becomes "+N more"); a peek shows fewer. */
export const MORE_AT = 60;
export const PEEK_MORE_AT = 24;
/** Sibling folders shown on each side of the focus (tree, radial). */
const SIBLINGS = 3;
const SIBLINGS_RADIAL = 2;

const COL = NODE_W + 80;
const ROW = NODE_H + 8;
const GROUP_GAP = 12;

type Slot = { item: Item } | { more: number } | { ghost: true };

/** The first items of a folder, with the rest folded into a "+N more" slot. */
function capped(items: Item[], cap: number, all: boolean): Slot[] {
  if (all || items.length <= cap) return items.map((item) => ({ item }));
  const shown = items.slice(0, cap - 1);
  return [...shown.map((item) => ({ item })), { more: items.length - shown.length }];
}

export function layoutGraph(
  kind: GraphLayoutKind,
  src: GraphSource,
  focus: Folder,
  opts: LayoutOptions,
): GraphLayout {
  return kind === 'tree' ? layoutTree(src, focus, opts) : layoutRadial(src, focus, opts);
}

function finish(
  kind: GraphLayoutKind,
  nodes: GraphNode[],
  edges: GraphEdge[],
  focusDepth: number,
  ghost: { x: number; y: number },
  more: MoreNode[],
  framed: (n: GraphNode) => boolean,
): GraphLayout {
  const box = (pts: { x: number; y: number }[]): Bounds => {
    const bs = pts.map((p) => nodeBox(kind, p, 'role' in p && p.role === 'focus'));
    return {
      minX: Math.min(...bs.map((b) => b.x - b.hw)),
      maxX: Math.max(...bs.map((b) => b.x + b.hw)),
      minY: Math.min(...bs.map((b) => b.y - b.hh)),
      maxY: Math.max(...bs.map((b) => b.y + b.hh)),
    };
  };
  const extras = [ghost, ...more];
  return {
    kind,
    nodes,
    edges,
    byId: new Map(nodes.map((n) => [n.item.id, n])),
    bounds: box([...nodes, ...extras]),
    frame: box([...nodes.filter(framed), ...extras]),
    focusDepth,
    ghost,
    more,
  };
}

// ---- tree -----------------------------------------------------------------------------------------

/** A smooth left-to-right link between two node centres. */
export function edgePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const x1 = a.x + NODE_W / 2;
  const x2 = b.x - NODE_W / 2;
  const mid = (x1 + x2) / 2;
  return `M ${x1} ${a.y} C ${mid} ${a.y}, ${mid} ${b.y}, ${x2} ${b.y}`;
}

export function layoutTree(src: GraphSource, focus: Folder, opts: LayoutOptions): GraphLayout {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const more: MoreNode[] = [];
  const chain = src.ancestors(focus); // root … focus
  const depth = chain.length - 1;
  const xAt = (d: number) => d * COL;
  const all = (id: Id) => !!opts.showAll?.has(id);
  const link = (from: GraphNode, to: GraphNode, role: NodeRole) =>
    edges.push({ from: from.item.id, to: to.item.id, role, d: edgePath(from, to) });

  // Children (and peeked descendants): a tidy tree, leaves stacked on one cursor.
  let cursor = 0;
  const seen = new Set<Id>([focus.id]);
  const pending: [Id, GraphNode][] = []; // edges, once the parent has its place
  function place(slot: Slot, d: number, parentId: Id, order: number): number {
    if (!('item' in slot)) {
      const y = cursor;
      cursor += ROW;
      if ('more' in slot) more.push({ parentId, count: slot.more, x: xAt(d), y });
      return y;
    }
    const item = slot.item;
    seen.add(item.id);
    const kids =
      item.type === 'folder' && opts.expanded.has(item.id)
        ? capped(
            src.children(item.id).filter((k) => !seen.has(k.id)),
            PEEK_MORE_AT,
            all(item.id),
          )
        : [];
    let y: number;
    if (kids.length) {
      if (cursor > 0) cursor += GROUP_GAP;
      const ys = kids.map((k, i) => place(k, d + 1, item.id, i));
      y = (ys[0] + ys[ys.length - 1]) / 2;
      cursor += GROUP_GAP;
    } else {
      y = cursor;
      cursor += ROW;
    }
    const n: GraphNode = {
      item,
      role: 'child',
      depth: d,
      x: xAt(d),
      y,
      parentId,
      order,
      side: 'right',
    };
    nodes.push(n);
    pending.push([parentId, n]);
    return y;
  }
  const slots = capped(src.children(focus.id), MORE_AT, all(focus.id));
  const ys = slots.map((s, i) => place(s, depth + 1, focus.id, i));
  const ghost = { x: xAt(depth + 1), y: ys.length ? cursor : 0 };
  const fy = ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : 0;
  const focusNode: GraphNode = {
    item: focus,
    role: 'focus',
    depth,
    x: xAt(depth),
    y: fy,
    parentId: chain.at(-2)?.id ?? null,
    order: 0,
    side: 'right',
  };
  nodes.push(focusNode);
  if (!ys.length) ghost.y = fy;
  const byId = new Map(nodes.map((n) => [n.item.id, n]));
  for (const [pid, n] of pending) link(byId.get(pid)!, n, 'child');

  // Ancestors on one line with the focus.
  const ancestors = chain.slice(0, -1).map((a, i): GraphNode => ({
    item: a,
    role: 'ancestor',
    depth: i,
    x: xAt(i),
    y: fy,
    parentId: chain[i - 1]?.id ?? null,
    order: 0,
    side: 'right',
  }));
  nodes.push(...ancestors);
  ancestors.forEach((a, i) => link(a, ancestors[i + 1] ?? focusNode, 'ancestor'));

  // A few sibling folders above and below the focus, so you can step sideways.
  const parent = ancestors.at(-1);
  if (parent) {
    const { above, below } = siblingsOf(src, parent.item as Folder, focus);
    const clear = FOCUS_H / 2 + ROW / 2 + GROUP_GAP;
    const add = (s: Item, y: number, order: number) => {
      const n: GraphNode = {
        item: s,
        role: 'sibling',
        depth,
        x: xAt(depth),
        y,
        parentId: parent.item.id,
        order,
        side: 'right',
      };
      nodes.push(n);
      link(parent, n, 'sibling');
    };
    above.forEach((s, i) => add(s, fy - clear - i * ROW, -1 - i));
    below.forEach((s, i) => add(s, fy + clear + i * ROW, 1 + i));
  }

  const start = Math.max(0, depth - 1);
  return finish('tree', nodes, edges, depth, ghost, more, (n) => n.depth >= start);
}

function siblingsOf(src: GraphSource, parent: Folder, focus: Folder, count = SIBLINGS) {
  const folders = src.children(parent.id).filter((s) => s.type === 'folder');
  const at = folders.findIndex((s) => s.id === focus.id);
  return {
    /** Nearest first. */
    above: folders.slice(Math.max(0, at - count), at).reverse(),
    below: folders.slice(at + 1, at + 1 + count),
  };
}

/** The room a node takes (for overlap checks): the tile and its name. */
export function nodeBox(
  kind: GraphLayoutKind,
  p: { x: number; y: number },
  focus = false,
): { x: number; y: number; hw: number; hh: number } {
  const m = METRICS[kind];
  const w = focus ? m.focusW : m.w;
  const h = focus ? m.focusH : m.h;
  if (kind === 'tree') return { x: p.x, y: p.y, hw: w / 2, hh: h / 2 };
  const tile = focus ? m.focusTile : m.tile;
  return { x: p.x, y: p.y - tile / 2 + h / 2, hw: w / 2, hh: h / 2 };
}

// ---- radial ---------------------------------------------------------------------------------------

interface Box {
  x: number;
  y: number;
  hw: number;
  hh: number;
}
/** Clear space kept between two nodes. */
const GAP_X = 16;
const GAP_Y = 8;
const hits = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < a.hw + b.hw + GAP_X && Math.abs(a.y - b.y) < a.hh + b.hh + GAP_Y;

/** An ellipse around a centre; angles run clockwise on screen from the right (0) through the bottom. */
interface Ring {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}
const RM = METRICS.radial;
const ASPECT = 1.25; // a node (tile and name) is a little wider than tall: so are the rings
const R0 = 150; // first ring, vertical radius
const R_MAX = 300; // a ring grows to this before spilling into the next
const RING_DX = RM.w + 36;
const RING_DY = RM.h + 24;
const FAN_R = 105; // a peek's fan, vertical radius
const ROW_R = RM.h + 10; // siblings stacked over and under the parent
const COL_R = RM.w + 56; // the path, leftwards
const COMFY = (55 * Math.PI) / 180; // preferred angle between neighbours, when there's room
const deg = (d: number) => (d * Math.PI) / 180;
/** How far a slot may slide along its ring to find a clear line to the centre. */
const LOOK = deg(9);

const pointOn = (r: Ring, t: number) => ({
  x: r.cx + r.rx * Math.cos(t),
  y: r.cy + r.ry * Math.sin(t),
});
const scaled = (r: Ring, k: number): Ring => ({ ...r, rx: r.rx * k, ry: r.ry * k });
const slotBox = (p: { x: number; y: number }): Box => nodeBox('radial', p);

class Board {
  boxes: Box[] = [];
  free(b: Box, also: Box[] = []) {
    return !this.boxes.some((o) => hits(o, b)) && !also.some((o) => hits(o, b));
  }
  add(b: Box) {
    this.boxes.push(b);
  }
}

/**
 * Walks an arc from `start` for at most `span`, dropping `n` slots where they are clear of everything on the board
 * and of each other, each at least `minGap` after the previous. Returns the angles that fit (maybe fewer than `n`).
 */
function sweep(
  board: Board,
  ring: Ring,
  n: number,
  start: number,
  span: number,
  minGap: number,
  see?: (p: Pt) => boolean,
) {
  const out: number[] = [];
  const mine: Box[] = [];
  const step = 3 / Math.max(ring.rx, ring.ry);
  let t = start;
  for (let i = 0; i < n; i++) {
    if (i) t = Math.max(t + step, out[i - 1] + minGap);
    for (;;) {
      if (t > start + span + 1e-9) return out;
      if (board.free(slotBox(pointOn(ring, t)), mine)) break;
      t += step;
    }
    // a little further on, a slot the centre can see? (a gap in the ring inside)
    if (see && !see(pointOn(ring, t)))
      for (let u = t + step; u < t + LOOK && u <= start + span; u += step) {
        const p = pointOn(ring, u);
        if (see(p) && board.free(slotBox(p), mine)) {
          t = u;
          break;
        }
      }
    out.push(t);
    mine.push(slotBox(pointOn(ring, t)));
  }
  return out;
}

/**
 * Fits `n` slots on an arc of at most `span` centred on `dir`, growing the ring up to `maxScale` until they do.
 * Spreads them as evenly as there's room for (up to `COMFY` apart) and centres the result on `dir`.
 */
function fitArc(
  board: Board,
  ring: Ring,
  n: number,
  dir: number,
  span: number,
  maxScale: number,
  see?: (p: Pt) => boolean,
): { ring: Ring; angles: number[] } | null {
  const start = dir - span / 2;
  const sw = (r: Ring, from: number, gap: number) => sweep(board, r, n, from, span, gap, see);
  for (let k = 1; ; k = Math.min(maxScale, k * 1.1)) {
    const r = scaled(ring, k);
    if (sw(r, start, 0).length === n) {
      // the widest even spacing that still fits
      const want = n > 1 ? Math.min(COMFY, span / (n - 1)) : 0;
      let best = sw(r, start, want);
      if (best.length < n) {
        let lo = 0;
        let hi = want;
        best = sw(r, start, 0);
        for (let i = 0; i < 7; i++) {
          const mid = (lo + hi) / 2;
          const a = sw(r, start, mid);
          if (a.length === n) ((best = a), (lo = mid));
          else hi = mid;
        }
      }
      // centre on dir: start the same spacing half the unused span later, if that still fits
      const used = best[n - 1] - best[0];
      const gap = n > 1 ? Math.min(...best.slice(1).map((t, i) => t - best[i])) : 0;
      const centred = sw(r, dir - used / 2, gap * 0.999);
      if (centred.length === n && centred[n - 1] <= start + span) best = centred;
      return { ring: r, angles: best };
    }
    if (k >= maxScale) return null;
  }
}

/** Places slots on rings around a centre; what doesn't fit spills into the next, wider ring. Returns the last ring. */
function placeRings(
  board: Board,
  ring: Ring,
  count: number,
  dir: number,
  span: number,
  maxRy: number,
  put: (i: number, x: number, y: number, t: number, spilled: boolean) => void,
): Ring {
  let done = 0;
  let r = ring;
  // Prefer slots the centre can see: a link that doesn't have to pass behind another node. Staggers an outer ring
  // into the gaps of the inner one. Where that doesn't fit, anywhere free.
  const others = board.boxes.filter(
    (b) => !(Math.abs(b.x - ring.cx) < b.hw && Math.abs(b.y - ring.cy) < b.hh),
  );
  const see = (p: Pt) => {
    for (const o of others)
      for (let i = 2; i < 16; i++) {
        const k = i / 16;
        const q = { x: ring.cx + (p.x - ring.cx) * k, y: ring.cy + (p.y - ring.cy) * k };
        if (Math.abs(q.x - o.x) < o.hw - 6 && Math.abs(q.y - o.y) < o.hh - 6) return false;
      }
    return true;
  };
  for (let guard = 0; done < count && guard < 24; guard++) {
    const maxScale = Math.max(1, maxRy / r.ry);
    const fit =
      fitArc(board, r, count - done, dir, span, maxScale, see) ??
      fitArc(board, r, count - done, dir, span, maxScale);
    if (fit) {
      fit.angles.forEach((t, i) => {
        const p = pointOn(fit.ring, t);
        board.add(slotBox(p));
        put(done + i, p.x, p.y, t, guard > 0);
      });
      return fit.ring;
    }
    // full: pack what fits on the widest ring, the rest goes one ring out
    const big = scaled(r, maxScale);
    const part = sweep(board, big, count - done, dir - span / 2, span, 0);
    part.forEach((t, i) => {
      const p = pointOn(big, t);
      board.add(slotBox(p));
      put(done + i, p.x, p.y, t, guard > 0);
    });
    done += part.length;
    r = { ...big, rx: big.rx + RING_DX, ry: big.ry + RING_DY };
    maxRy = r.ry * 1.25;
  }
  return r;
}

interface Tile {
  x: number;
  y: number;
  r: number;
}
type Pt = { x: number; y: number };
const bez = (p0: Pt, c1: Pt, c2: Pt, p3: Pt, t: number): Pt => {
  const u = 1 - t;
  const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return {
    x: a * p0.x + b * c1.x + c * c2.x + d * p3.x,
    y: a * p0.y + b * c1.y + c * c2.y + d * p3.y,
  };
};
/** What passing behind a node costs a route, against how far it bows to avoid it: a detour, not a loop. */
const CROSS = 160;
const inside = (p: Pt, o: Box, pad = 4) =>
  Math.abs(p.x - o.x) < o.hw + pad && Math.abs(p.y - o.y) < o.hh + pad;

/**
 * A curved link from tile `a` to tile `b`, steered around the other nodes. Beside each other, it leaves `a` from
 * the side facing `b` and enters `b` from the side facing `a`, level at both ends (a mind-map swoop); stacked, it
 * leaves from the top or bottom instead. Of a handful of candidates (tension, and the bow pushed either way) the one
 * that crosses the fewest nodes wins, weighed against how far it bows. Always `M … C …`, to animate against tree edges.
 */
function route(
  a: GraphNode,
  b: GraphNode,
  ta: Tile,
  tb: Tile,
  bBox: Box,
  obstacles: (Box & { id: Id })[],
): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const s = Math.sign(dx) || 1;
  const v = Math.sign(dy) || 1;
  const prefersLevel = Math.abs(dx) - ta.r - tb.r > 40;
  const pad = 120;
  const lo = { x: Math.min(a.x, b.x) - pad, y: Math.min(a.y, b.y) - pad };
  const hi = { x: Math.max(a.x, b.x) + pad, y: Math.max(a.y, b.y) + pad };
  const near = obstacles.filter(
    (o) =>
      o.id !== a.item.id &&
      o.id !== b.item.id &&
      o.x + o.hw > lo.x &&
      o.x - o.hw < hi.x &&
      o.y + o.hh > lo.y &&
      o.y - o.hh < hi.y,
  );
  const f = (q: Pt) => `${Math.round(q.x * 10) / 10} ${Math.round(q.y * 10) / 10}`;
  let best = '';
  let bestCost = Infinity;
  // the preferred way first; the other only if it crosses less
  for (const level of prefersLevel ? [true, false] : [false, true]) {
    if (level && Math.abs(dx) - ta.r - tb.r < 8) continue;
    const p0 = level ? { x: a.x + s * ta.r, y: a.y } : { x: a.x, y: a.y + v * ta.r };
    // from below, a node is entered at its tile; from above, under its name
    const p3 = level
      ? { x: b.x - s * tb.r, y: b.y }
      : { x: b.x, y: v > 0 ? b.y - tb.r : bBox.y + bBox.hh };
    const reach = level ? Math.abs(p3.x - p0.x) : Math.abs(p3.y - p0.y);
    const penalty = level === prefersLevel ? 0 : 90;
    for (const k of [0.5, 0.3, 0.75, 1]) {
      for (const off of [0, -24, 24, -48, 48, -80, 80]) {
        const h = Math.max(28, reach * k);
        const c1 = level ? { x: p0.x + s * h, y: p0.y + off } : { x: p0.x + off, y: p0.y + v * h };
        const c2 = level ? { x: p3.x - s * h, y: p3.y + off } : { x: p3.x + off, y: p3.y - v * h };
        let crossed = 0;
        for (const o of near) {
          for (let i = 1; i < 24; i++) {
            if (inside(bez(p0, c1, c2, p3, i / 24), o)) {
              crossed++;
              break;
            }
          }
          if (crossed * CROSS > bestCost) break;
        }
        const cost = crossed * CROSS + Math.abs(off) * 1.5 + Math.abs(k - 0.5) * 60 + penalty;
        if (cost < bestCost) {
          bestCost = cost;
          best = `M ${f(p0)} C ${f(c1)}, ${f(c2)}, ${f(p3)}`;
        }
        if (bestCost === 0) return best;
      }
    }
  }
  return best;
}
/** A bracket on the left of a column: parent to a sibling stacked above or below it. */
function bracket(a: Tile, b: Tile): string {
  const x1 = a.x - a.r;
  const x2 = b.x - b.r;
  const bend = Math.min(x1, x2) - 44;
  return `M ${x1} ${a.y} C ${bend} ${a.y}, ${bend} ${b.y}, ${x2} ${b.y}`;
}

export function layoutRadial(src: GraphSource, focus: Folder, opts: LayoutOptions): GraphLayout {
  const board = new Board();
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const more: MoreNode[] = [];
  const chain = src.ancestors(focus);
  const depth = chain.length - 1;
  const all = (id: Id) => !!opts.showAll?.has(id);
  const boxOf = (n: GraphNode): Box => nodeBox('radial', n, n.role === 'focus');
  const tileOf = (n: GraphNode): Tile => ({
    x: n.x,
    y: n.y,
    r: (n.role === 'focus' ? RM.focusTile : RM.tile) / 2 + 2,
  });
  const add = (n: GraphNode) => (nodes.push(n), board.add(boxOf(n)), n);
  const links: { a: GraphNode; b: GraphNode; role: NodeRole; far?: boolean }[] = [];
  const sideOf = (t: number): GraphNode['side'] => (Math.cos(t) < -0.2 ? 'left' : 'right');

  const focusNode = add({
    item: focus,
    role: 'focus',
    depth,
    x: 0,
    y: 0,
    parentId: chain.at(-2)?.id ?? null,
    order: 0,
    side: 'right',
  });

  // The path, left of the centre: the parent with its sibling folders stacked over and under it, then the rest.
  // Placed first, so the rings flow around it.
  const parentFolder = chain.at(-2);
  if (parentFolder) {
    const { above, below } = siblingsOf(src, parentFolder, focus, SIBLINGS_RADIAL);
    const px = -R0 * ASPECT - 40;
    const parent = add({
      item: parentFolder,
      role: 'ancestor',
      depth: depth - 1,
      x: px,
      y: 0,
      parentId: chain.at(-3)?.id ?? null,
      order: 0,
      side: 'left',
    });
    const sib = (s: Item, y: number, order: number) => {
      const n = add({
        item: s,
        role: 'sibling',
        depth,
        x: px,
        y,
        parentId: parentFolder.id,
        order,
        side: 'left',
      });
      edges.push({
        from: parentFolder.id,
        to: s.id,
        role: 'sibling',
        d: bracket(tileOf(parent), tileOf(n)),
      });
    };
    above.forEach((s, i) => sib(s, -(i + 1) * ROW_R, -1 - i));
    below.forEach((s, i) => sib(s, (i + 1) * ROW_R, 1 + i));
    links.push({ a: parent, b: focusNode, role: 'ancestor' });
    let prev = parent;
    for (let i = chain.length - 3; i >= 0; i--) {
      const a = add({
        item: chain[i],
        role: 'ancestor',
        depth: i,
        x: prev.x - COL_R,
        y: 0,
        parentId: chain[i - 1]?.id ?? null,
        order: 0,
        side: 'left',
      });
      links.push({ a, b: prev, role: 'ancestor' });
      prev = a;
    }
  }

  // Children: folders (and pinned items) on the inner ring, files outside, once there are enough to sort.
  const slots = capped(src.children(focus.id), MORE_AT, all(focus.id));
  const items = slots.filter((s): s is { item: Item } => 'item' in s);
  const inner = items.filter((s) => s.item.pinnedAt || s.item.type === 'folder');
  const split = items.length > 8 && inner.length > 0 && inner.length < items.length;
  const groups: Slot[][] = split
    ? [inner, slots.filter((s) => !inner.includes(s as { item: Item }))]
    : [slots];
  groups[groups.length - 1] = [...groups[groups.length - 1], { ghost: true }];

  const span = parentFolder ? deg(290) : deg(330);
  // clockwise from the top left: the ring reads like a clock face
  const dir = 0;
  let ring: Ring = { cx: 0, cy: 0, rx: R0 * ASPECT, ry: R0 };
  let ghost = { x: 0, y: 0 };
  let order = 0;
  const childNodes: GraphNode[] = [];
  const placeGroup = (group: Slot[], outer: boolean) => {
    // few items get a short arc, centred on the right; many wrap all the way round
    const arc = Math.min(span, Math.max(deg(120), group.length * deg(42)));
    const last = placeRings(
      board,
      ring,
      group.length,
      dir,
      arc,
      outer ? ring.ry * 1.4 : R_MAX,
      (i, x, y, t, spilled) => {
        const slot = group[i];
        if ('ghost' in slot) ghost = { x, y };
        else if ('more' in slot) more.push({ parentId: focus.id, count: slot.more, x, y });
        else {
          const n = add({
            item: slot.item,
            role: 'child',
            depth: depth + 1,
            x,
            y,
            parentId: focus.id,
            order: order++,
            side: sideOf(t),
          });
          childNodes.push(n);
          links.push({ a: focusNode, b: n, role: 'child', far: outer || spilled });
        }
      },
    );
    ring = { cx: 0, cy: 0, rx: last.rx + RING_DX, ry: last.ry + RING_DY };
  };

  // Peeks: a fan of the folder's children on its far side, collision-checked like everything else.
  const seen = new Set<Id>([focus.id, ...items.map((s) => s.item.id)]);
  const fan = (from: GraphNode, origin: { x: number; y: number }) => {
    if (from.item.type !== 'folder' || !opts.expanded.has(from.item.id)) return;
    const kids = capped(
      src.children(from.item.id).filter((k) => !seen.has(k.id)),
      PEEK_MORE_AT,
      all(from.item.id),
    );
    kids.forEach((k) => 'item' in k && seen.add(k.item.id));
    if (!kids.length) return;
    const out = Math.atan2(from.y - origin.y, (from.x - origin.x) / ASPECT);
    const arc = Math.min(deg(150), Math.max(deg(50), kids.length * deg(22)));
    const placed: GraphNode[] = [];
    let i0 = 0;
    placeRings(
      board,
      { cx: from.x, cy: from.y, rx: FAN_R * ASPECT, ry: FAN_R },
      kids.length,
      out,
      arc,
      FAN_R * 4,
      (i, x, y, t) => {
        const k = kids[i];
        if ('more' in k) return void more.push({ parentId: from.item.id, count: k.more, x, y });
        if (!('item' in k)) return;
        const n = add({
          item: k.item,
          role: 'child',
          depth: from.depth + 1,
          x,
          y,
          parentId: from.item.id,
          order: i0++,
          side: sideOf(t),
        });
        placed.push(n);
        links.push({ a: from, b: n, role: 'child' });
      },
    );
    for (const n of placed) fan(n, from);
  };

  placeGroup(groups[0], false);
  // peeks before the outer ring, so the files flow around them
  for (const n of [...childNodes]) fan(n, focusNode);
  if (groups[1]) {
    const before = childNodes.length;
    placeGroup(groups[1], true);
    for (const n of childNodes.slice(before)) fan(n, focusNode);
  }
  if (!slots.length) ghost = { x: R0 * ASPECT, y: 0 };

  // Route the links last, when every node (and the + and "more" slots) is in place to steer around.
  const obstacles = [
    ...nodes.map((n) => ({ id: n.item.id, ...boxOf(n) })),
    ...[ghost, ...more].map((p) => ({ id: '', ...slotBox(p) })),
  ];
  for (const l of links)
    edges.push({
      from: l.a.item.id,
      to: l.b.item.id,
      role: l.role,
      far: l.far,
      d: route(l.a, l.b, tileOf(l.a), tileOf(l.b), boxOf(l.b), obstacles),
    });

  return finish(
    'radial',
    nodes,
    edges,
    depth,
    ghost,
    more,
    (n) => n.role !== 'ancestor' || n.item.id === parentFolder?.id,
  );
}

// ---- paths ----------------------------------------------------------------------------------------

/** The nodes on the way from `id` to the focus (both included): what hovering a node lights up. */
export function pathToFocus(g: GraphLayout, id: Id, focusId: Id): Set<Id> {
  const up = (from: Id) => {
    const out: Id[] = [];
    for (
      let n = g.byId.get(from);
      n && out.length < 512;
      n = n.parentId ? g.byId.get(n.parentId) : undefined
    )
      out.push(n.item.id);
    return out;
  };
  const mine = up(id);
  const theirs = up(focusId);
  const res = new Set<Id>();
  for (const x of mine) {
    res.add(x);
    const at = theirs.indexOf(x);
    if (at >= 0) {
      theirs.slice(0, at).forEach((y) => res.add(y));
      break;
    }
  }
  return res;
}
