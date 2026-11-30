/**
 * The window manager. Everything that isn't the folder graph opens in a window: files, Recent, Trash, Settings…
 * Several can be open at once; they float over the graph, can be dragged by their header, resized from any edge,
 * snapped (drag to the left or right edge for a half, to the top to maximise), minimised to the tray (bottom
 * right, beside the dock), and are remembered across reloads.
 *
 * The URL always names the focused window (or the folder, when the graph has focus): navigating to a URL opens
 * or focuses its window (`sync`), and focusing a window updates the URL. Each URL maps to a window `key`
 * (views.ts): `/settings/tokens` and `/settings/profile` share the Settings window; each file has its own.
 *
 *   wm.open('/trash')    wm.close(id)    wm.focus(id)    wm.minimize(id)    wm.snap(id, 'left')
 */
import { inShowcase } from '#lib/showcase.ts';
import { goto } from '$app/navigation';

export type WinState = 'normal' | 'max' | 'left' | 'right';
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Win {
  id: string;
  /** Identity of the content (`file:f_0007`, `settings`): opening the same key focuses the window. */
  key: string;
  href: string;
  /** Remembered floating geometry, also while snapped or maximised. */
  rect: Rect;
  state: WinState;
  min: boolean;
  z: number;
  /** Where the window grows from when it opens (the node it came from). Consumed by the first render. */
  origin?: Rect | null;
}

/** What a URL shows: the folder graph, or a window. Supplied by views.ts (kept out of here to avoid import cycles). */
export type Target =
  | { type: 'folder'; folderId: string }
  | { type: 'window'; key: string; size: WinSize; state?: WinState; folderId?: string };

/**
 * A new window's size: `reading` a document's measure, `wide` sheets, drawings and editors, `list` the pages that
 * list things or hold a short form (Recent, Trash, Shared links, Admin, Settings, Keyboard shortcuts,
 * Not found): narrow and only as tall as a short list needs.
 */
export type WinSize = 'reading' | 'wide' | 'list';

const STORE_KEY = 'folio-windows';
const MAX_KEY = 'folio-open-maximized';
/** Clear of the island tabs at the top and bottom, the dock column on the left (`side`), and the screen edges. */
export const EDGE = { top: 56, bottom: 56, side: 56, right: 12, gap: 8 };
export const MIN = { w: 320, h: 200 };
/** Under this width windows are always maximised and can't be dragged. */
export const NARROW = 760;

const path = (url: { pathname: string; search: string }) => url.pathname + url.search;

class WindowManager {
  windows = $state<Win[]>([]);
  focused = $state<string | null>(null);
  /** The folder drawn behind the windows. */
  folderId = $state<string | null>(null);
  vw = $state(typeof innerWidth === 'number' ? innerWidth : 1440);
  vh = $state(typeof innerHeight === 'number' ? innerHeight : 900);
  /** Snap target shown while dragging. */
  preview = $state<WinState | null>(null);
  /** New windows open maximised (Settings → Appearance). */
  openMaximized = $state(
    typeof localStorage !== 'undefined' && localStorage.getItem(MAX_KEY) === '1',
  );

  #z = 1;
  #seq = 0;
  #resolve: (href: string) => Target | null = () => null;
  #folderHref: (folderId: string | null) => string = () => '/files';

  get narrow() {
    return this.vw < NARROW;
  }
  get top(): Win | undefined {
    return this.windows.find((w) => w.id === this.focused);
  }
  get visible() {
    return this.windows.filter((w) => !w.min);
  }
  /** The focused window is maximised: it owns the whole viewport and the islands step aside. */
  get fullscreen() {
    return !this.narrow && this.top?.state === 'max';
  }
  get minimized() {
    return this.windows.filter((w) => w.min);
  }

  /** Call once, before the first `sync`. Restores the windows of the last session. */
  init(resolve: (href: string) => Target | null, folderHref: (folderId: string | null) => string) {
    this.#resolve = resolve;
    this.#folderHref = folderHref;
    if (typeof localStorage === 'undefined' || inShowcase) return;
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as {
        folderId: string | null;
        windows: Win[];
      } | null;
      if (!saved) return;
      this.folderId = saved.folderId;
      this.windows = saved.windows
        .map((w) => ({ w, t: resolve(w.href) }))
        .filter(
          (x): x is { w: Win; t: Extract<Target, { type: 'window' }> } => x.t?.type === 'window',
        )
        .map(({ w, t }) => ({ ...w, key: t.key, origin: null }));
      // Stored z values can collide or be stale: renumber them in stacking order, and focus the top window
      // (not minimised), so a window that was in front before the reload is still the one in front and focused.
      [...this.windows].sort((a, b) => a.z - b.z).forEach((w, i) => (w.z = i + 1));
      this.#z = this.windows.length + 1;
      this.focused =
        [...this.windows].filter((w) => !w.min).sort((a, b) => b.z - a.z)[0]?.id ?? null;
      // ids must stay unique: windows that no longer resolve were dropped, so count from the highest id kept
      this.#seq = Math.max(0, ...this.windows.map((w) => Number(w.id.slice(1)) || 0));
    } catch {
      /* a corrupt entry just means no windows */
    }
  }
  save() {
    if (typeof localStorage === 'undefined' || inShowcase) return;
    const windows = this.windows.map(({ origin: _o, ...w }) => w);
    localStorage.setItem(STORE_KEY, JSON.stringify({ folderId: this.folderId, windows }));
  }

  /** The URL changed: show its folder, or open / focus its window. */
  sync(url: { pathname: string; search: string }, origin?: Rect | null) {
    const t = this.#resolve(path(url));
    if (!t) return;
    if (t.type === 'folder') {
      this.folderId = t.folderId;
      this.focused = null;
    } else {
      const found = this.windows.find((w) => w.key === t.key);
      if (found) {
        found.href = path(url);
        found.min = false;
        this.#raise(found);
      } else {
        if (t.folderId && !this.folderId) this.folderId = t.folderId;
        const w: Win = {
          id: `w${++this.#seq}`,
          key: t.key,
          href: path(url),
          rect: this.#place(t.size),
          state: this.narrow ? 'normal' : (t.state ?? (this.openMaximized ? 'max' : 'normal')),
          min: false,
          z: 0,
          origin,
        };
        this.windows.push(w);
        this.#raise(w);
      }
    }
    this.save();
  }

  /** Opens (or focuses) the window for a URL. */
  open(href: string) {
    return goto(href);
  }
  focus(id: string) {
    const w = this.windows.find((x) => x.id === id);
    if (!w) return;
    const changed = this.focused !== id || w.min;
    w.min = false;
    this.#raise(w);
    if (changed) this.#follow();
  }
  /** Gives the focus back to the graph (a click on it). */
  focusGraph() {
    if (this.focused === null) return;
    this.focused = null;
    this.#follow();
  }
  close(id: string) {
    this.windows = this.windows.filter((w) => w.id !== id);
    if (this.focused === id) this.#focusNext();
    this.save();
  }
  minimize(id: string) {
    const w = this.windows.find((x) => x.id === id);
    if (!w) return;
    w.min = true;
    if (this.focused === id) this.#focusNext();
    this.save();
  }
  /** Points a window at another URL of its own kind (previous / next file) without opening a new one. */
  retarget(id: string, href: string) {
    const w = this.windows.find((x) => x.id === id);
    const t = this.#resolve(href);
    if (!w || t?.type !== 'window') return;
    const other = this.windows.find((x) => x.key === t.key && x.id !== id);
    if (other) this.windows = this.windows.filter((x) => x.id !== other.id);
    w.key = t.key;
    w.href = href;
    void goto(href, { replace: true });
    this.save();
  }
  snap(id: string, state: WinState) {
    const w = this.windows.find((x) => x.id === id);
    if (!w) return;
    w.state = w.state === state && state !== 'normal' ? 'normal' : state;
    this.save();
  }
  toggleMax(id: string) {
    const w = this.windows.find((x) => x.id === id);
    if (w) this.snap(id, w.state === 'max' ? 'normal' : 'max');
  }
  setRect(id: string, rect: Rect) {
    const w = this.windows.find((x) => x.id === id);
    if (!w) return;
    w.rect = this.clamp(rect);
    w.state = 'normal';
  }
  /** Cycles the focus through the open windows and the graph (the `` ` `` key). */
  cycle() {
    const order = [...this.visible].sort((a, b) => a.z - b.z);
    if (!order.length) return;
    const i = order.findIndex((w) => w.id === this.focused);
    // from the top window, step down to the lowest (bringing it up); from the graph, go to the top one
    const next = i === -1 ? order.at(-1)! : order[0];
    if (i !== -1 && order.length === 1) return this.focusGraph();
    this.focus(next.id);
  }
  setOpenMaximized(on: boolean) {
    this.openMaximized = on;
    if (!inShowcase) localStorage.setItem(MAX_KEY, on ? '1' : '0');
  }

  /** The rectangle a window is drawn in, given its state. */
  frame(w: Win): Rect {
    const area = {
      x: EDGE.side,
      y: EDGE.top,
      w: this.vw - EDGE.side - EDGE.right,
      h: this.vh - EDGE.top - EDGE.bottom,
    };
    if (this.narrow) return { x: 8, y: area.y, w: this.vw - 16, h: area.h };
    const half = (area.w - EDGE.gap) / 2;
    switch (w.state) {
      case 'max':
        return { x: 0, y: 0, w: this.vw, h: this.vh }; // the islands step aside (Stage)
      case 'left':
        return { ...area, w: half };
      case 'right':
        return { ...area, x: area.x + half + EDGE.gap, w: half };
      default:
        return w.rect;
    }
  }
  /** Keeps at least the header reachable. */
  clamp(r: Rect): Rect {
    const w = Math.max(MIN.w, Math.min(r.w, this.vw - EDGE.side - EDGE.right));
    const h = Math.max(MIN.h, Math.min(r.h, this.vh - 16));
    return {
      w,
      h,
      x: Math.min(Math.max(r.x, 120 - w), this.vw - 120),
      y: Math.min(Math.max(r.y, 8), this.vh - 48),
    };
  }

  #raise(w: Win) {
    w.z = ++this.#z;
    this.focused = w.id;
  }
  #focusNext() {
    const next = [...this.visible].sort((a, b) => b.z - a.z)[0];
    this.focused = next?.id ?? null;
    this.#follow();
  }
  /** Puts the focused window's URL (or the folder's) in the address bar. */
  #follow() {
    const href = this.top?.href ?? this.#folderHref(this.folderId);
    if (typeof location !== 'undefined' && location.pathname + location.search !== href) {
      void goto(href, { replace: true });
    }
    this.save();
  }
  /** A new window's floating rect: centred in the area, cascading from the last open one. */
  #place(size: WinSize): Rect {
    const areaW = this.vw - EDGE.side - EDGE.right;
    const areaH = this.vh - EDGE.top - EDGE.bottom;
    const w = Math.min(
      areaW,
      size === 'wide' ? Math.max(720, Math.round(areaW * 0.78)) : size === 'list' ? 720 : 820,
    );
    const h = Math.min(areaH, Math.round(areaH * 0.92), size === 'list' ? 560 : Infinity);
    const n = this.visible.filter((x) => x.state === 'normal').length;
    const step = 28 * (n % 6);
    return this.clamp({
      x: Math.round(EDGE.side + (areaW - w) / 2) + step,
      y: EDGE.top + step,
      w,
      h: h - step,
    });
  }
}

export const wm = new WindowManager();

if (typeof window !== 'undefined') {
  addEventListener('resize', () => {
    wm.vw = innerWidth;
    wm.vh = innerHeight;
  });
}
