/**
 * The write queue and snapshot logic of the client cache, without Svelte or the network (those are injected),
 * so it can be unit tested. See docs/proposals/architecture.md "Client cache and optimistic writes".
 *
 *  - `snapshot`: the server's tree at a revision. Replaced by a revalidation, merged into by confirmed writes.
 *  - `entries`: the FIFO queue. Ops are optimistic (they show in the view at once); tasks (content saves, shares)
 *    are not, but they run in the same order so that revisions arrive one by one.
 *  - `view()` = applyOps(snapshot, pending ops). A failed op is dropped and the view reverts.
 */
import { ApiError } from './api.ts';
import {
  applyOps,
  applyTrash,
  checkOp,
  mergeEffect,
  reconcileRev,
  subtreeOf,
  itemIn,
  pathOfIn,
  type Effect,
  type Op,
  type OpInput,
  type Snapshot,
  type Tree,
} from './tree.ts';
import type { Limits, TrashEntry } from './types.ts';

export interface Reply {
  /** `Folio-Tree-Rev` of the response, when it had one. */
  rev: number | null;
  effect?: Effect;
}

export interface EngineDeps {
  /** Sends one op and maps the response. Throws `ApiError`. */
  send(op: Op): Promise<Reply>;
  /** `GET /api/tree` with `If-None-Match: known`. */
  fetchTree(known: number | null): Promise<Snapshot | 'unchanged'>;
  limits(): Limits | null;
  /** A queued op failed (it is already dropped from the view). */
  onError(error: unknown, op: Op): void;
  /** Anything the view depends on changed. */
  onChange(): void;
  persist?(snapshot: Snapshot): void;
  /** A revalidation finished: `ok` false when the server could not be reached. */
  onSync?(ok: boolean): void;
  now?(): string;
}

type Entry =
  | { kind: 'op'; op: Op }
  | {
      kind: 'task';
      run: () => Promise<Reply & { value?: unknown }>;
      resolve: (v: unknown) => void;
      reject: (e: unknown) => void;
    };

let opCounter = 0;

export class Engine {
  snapshot: Snapshot | null = null;
  #entries: Entry[] = [];
  #trashBase: TrashEntry[] | null = null;
  #view: Tree | null = null;
  #running = false;
  #done = new Map<string, (ok: boolean) => void>();
  #settle(opId: string, ok: boolean) {
    this.#done.get(opId)?.(ok);
    this.#done.delete(opId);
  }
  #revalidating: Promise<void> | null = null;
  #idle: (() => void)[] = [];
  #deps: EngineDeps;

  constructor(deps: EngineDeps) {
    this.#deps = deps;
  }

  get pending(): Op[] {
    return this.#entries.flatMap((e) => (e.kind === 'op' ? [e.op] : []));
  }
  /** Ops or tasks not yet confirmed. */
  get busy(): boolean {
    return this.#entries.length > 0;
  }

  #changed() {
    this.#view = null;
    this.#deps.onChange();
  }

  /** The tree the UI shows. Null until a snapshot exists. */
  view(): Tree | null {
    if (!this.snapshot) return null;
    return (this.#view ??= applyOps(this.snapshot.tree, this.pending));
  }

  trashView(): TrashEntry[] | null {
    return this.#trashBase ? applyTrash(this.#trashBase, this.pending) : null;
  }
  setTrash(entries: TrashEntry[] | null) {
    this.#trashBase = entries;
    this.#changed();
  }

  /** Replace the snapshot (boot from the cache, or a fresh read). Pending ops stay on top. */
  setSnapshot(s: Snapshot | null) {
    this.snapshot = s;
    this.#changed();
  }

  clear() {
    for (const id of [...this.#done.keys()]) this.#settle(id, false);
    this.snapshot = null;
    this.#entries = [];
    this.#trashBase = null;
    this.#changed();
  }

  // ---- writes -------------------------------------------------------------------------------

  /** Checks the op locally; if it passes it enters the view at once and the queue. */
  /**
   * `done` settles when the server has answered: true = confirmed, false = failed (or dropped). Success feedback
   * ("Created …") should wait for it so it cannot be followed by an error about the same action.
   */
  enqueue(
    input: OpInput,
  ): { ok: true; op: Op; done: Promise<boolean> } | { ok: false; error: ApiError } {
    const tree = this.view();
    if (!tree)
      return { ok: false, error: new ApiError('unknown', 'Not loaded yet', { local: true }) };
    const error = checkOp(tree, input, this.#deps.limits());
    if (error) return { ok: false, error };
    const op = {
      ...input,
      opId: `op${++opCounter}`,
      at: this.#deps.now?.() ?? new Date().toISOString(),
    } as Op;
    if (op.type === 'trash') {
      const item = itemIn(tree, op.id)!;
      op.captured = subtreeOf(tree, item);
      op.originalPath = pathOfIn(tree, item);
    }
    const done = new Promise<boolean>((r) => this.#done.set(op.opId, r));
    this.#entries.push({ kind: 'op', op });
    this.#changed();
    void this.#pump();
    return { ok: true, op, done };
  }

  /** Runs `run` after everything queued before it. Not optimistic. Rejects with the error. */
  task<T>(run: () => Promise<Reply & { value?: T }>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.#entries.push({ kind: 'task', run, resolve: resolve as (v: unknown) => void, reject });
      void this.#pump();
    });
  }

  /** Resolves when the queue is empty. */
  whenIdle(): Promise<void> {
    return this.busy || this.#running ? new Promise((r) => this.#idle.push(r)) : Promise.resolve();
  }

  #drop(entry: Entry) {
    const i = this.#entries.indexOf(entry);
    if (i >= 0) this.#entries.splice(i, 1);
  }

  async #pump() {
    if (this.#running) return;
    this.#running = true;
    try {
      while (this.#entries.length) {
        const entry = this.#entries[0]!;
        try {
          const reply = entry.kind === 'op' ? await this.#deps.send(entry.op) : await entry.run();
          this.#confirm(entry, reply);
          if (entry.kind === 'op') this.#settle(entry.op.opId, true);
          if (entry.kind === 'task') entry.resolve((reply as { value?: unknown }).value);
        } catch (e) {
          this.#drop(entry);
          this.#changed();
          if (entry.kind === 'op') {
            this.#deps.onError(e, entry.op);
            this.#settle(entry.op.opId, false);
          } else entry.reject(e);
          void this.revalidate(); // after any failed write
        }
      }
    } finally {
      this.#running = false;
      for (const r of this.#idle.splice(0)) r();
    }
  }

  /** A write succeeded: merge its entity, advance the rev only if it is exactly +1, drop the op in the same step. */
  #confirm(entry: Entry, reply: Reply) {
    const snap = this.snapshot;
    let refetch = !!reply.effect?.stale;
    if (snap) {
      const how = reconcileRev(snap.rev, reply.rev);
      this.snapshot = {
        rev: how === 'advance' ? reply.rev! : snap.rev,
        tree: mergeEffect(snap.tree, reply.effect),
      };
      if (how === 'gap') refetch = true;
      if (how !== 'gap' && !refetch) this.#deps.persist?.(this.snapshot);
    }
    if (entry.kind === 'op' && this.#trashBase)
      this.#trashBase = applyTrash(this.#trashBase, [entry.op]);
    this.#drop(entry);
    this.#changed();
    if (refetch) void this.revalidate();
  }

  // ---- reads --------------------------------------------------------------------------------

  /** Conditional refetch of the tree. Concurrent calls share one request. */
  revalidate(): Promise<void> {
    return (this.#revalidating ??= (async () => {
      try {
        const known = this.snapshot?.rev ?? null;
        const res = await this.#deps.fetchTree(known);
        // A reply older than what writes have already confirmed is ignored.
        if (res !== 'unchanged' && (!this.snapshot || res.rev >= this.snapshot.rev)) {
          this.snapshot = res;
          this.#deps.persist?.(res);
          this.#changed();
        }
        this.#deps.onSync?.(true);
      } catch {
        this.#deps.onSync?.(false);
        // offline or a transient failure: the cached snapshot stays; the next trigger retries (401 is handled by the api layer)
      } finally {
        this.#revalidating = null;
      }
    })());
  }
}
