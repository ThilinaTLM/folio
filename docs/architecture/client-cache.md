# Client cache

The SPA keeps a fast cache of the server's tree and writes to it optimistically. The server holds the only real copy.
Code: `web/src/lib/store` (module map in `web/src/lib/store/README.md`). Tests: `tree.test.ts`, `engine.test.ts`,
`rawurl.test.ts`.

## Rules

- **MUST: this is a cache, not local-first.** There is no offline queue, no merge and no conflict resolution. Ops are
  never persisted, so nothing replays after a reload, and `beforeunload` warns while the queue is busy. _Why:_ under
  last-write-wins, a local-first model would need conflict handling the product deliberately avoids
  ([data.md](data.md)).
- **MUST: the view is derived:** `applyOps(snapshot, pending)` (`tree.ts`). Rollback is dropping an op, so ops have no
  undo code of their own, and a refetch while ops are in flight cannot lose them.
- **MUST: writes go to the server one at a time, in FIFO order** (`engine.ts`): optimistic _ops_ and non-optimistic
  _tasks_ (content saves, shares) share one queue, so revisions arrive one by one. A reply whose `Folio-Tree-Rev` is
  exactly the known rev + 1 merges its entity and advances the rev, so the next revalidation is still a `304`. Any gap
  (another tab, device or guest wrote) triggers a refetch.
- **MUST: content is never written to IndexedDB.** Only the last tree snapshot is stored, per user ID, and it is
  cleared on logout, on a `401` and when a different user signs in. _Why:_ shared machines; content can be large and
  private.
- **Local checks mirror the server** (name clash, cycle, kind on rename, size limit, `builtin_folder` for renaming, moving, copying or trashing a built-in folder) and refuse with the server's
  error codes. The server stays the authority.
- **Optimistic:** create, rename, move, copy, pin, folder metadata, trash, restore, delete forever and empty trash.
  **Not optimistic:** content saves and uploads (they show progress), shares (the token comes from the server), auth
  and admin.
- **A failed content save never reverts the editor.** The text stays and the save state offers a retry.
- **Components read through the store** (`store`, or `PublicModel` on share pages) and write through
  `web/src/lib/app/actions.ts`, so toasts and undo stay consistent. They never call `/api` directly.
- `map.ts` is the only snake_case → camelCase mapping.

## Design

```mermaid
flowchart LR
  S["Snapshot<br/>(GET /api/tree, rev N)"] --> V["View = applyOps(snapshot, pending)"]
  P["Pending ops (FIFO)"] --> V
  V --> UI[Canvas and windows]
  UI -->|mutation| P
  P -->|one at a time| API["/api"]
  API -->|entity + Folio-Tree-Rev| S
  API -->|error: drop op, toast, revalidate| P
```

- **Boot:** paint from the IndexedDB snapshot, then revalidate with `If-None-Match`. Revalidation also runs when the
  tab becomes visible, when the browser goes back online, every 60 s while visible, and after any failed write.
- **Client-generated IDs** let later ops refer to an item before the server confirms it. A copy shows descendants
  under temporary IDs (`<newId>:<srcId>`) until the reply carries the real ones.
- **Content** is fetched on open into an in-memory LRU keyed by hash (`content.ts`, 50 MiB). `GET …/content` uses the
  hash as its `ETag`, so reopening costs a `304`, or nothing while the cached hash still matches the tree. Hover or
  focus prefetches files under 1 MiB; hover waits until the pointer rests 150 ms (`HOVER_PREFETCH_MS`), so sweeping
  across the canvas fetches nothing.
- **Raw URLs** (sandboxed content, [security.md](security.md)) are refreshed 60 s before they expire (`rawurl.ts`).
  Minted URLs are kept in memory per file source and content hash (`RawUrlCache`) and reused while they have more than
  2 minutes left, so reopening a file or a Markdown image asks for no new URL, and the same URL lets the browser cache
  serve the bytes. A viewer's load error asks for a fresh one. Cleared on sign-out; never persisted.
- **`GET /api/tree` revalidation is cheap on the server:** an unchanged tree answers `304` from the session's user row
  alone, without reading tree rows, so polling and focus checks cost one D1 row each.
- **Public share pages** use the same model in memory only (`public.svelte.ts`), built from `GET /api/public/:token`.

## Change risk

| Area                                 | Risk   | Why                                                 | Required care                                    |
| ------------------------------------ | ------ | --------------------------------------------------- | ------------------------------------------------ |
| `tree.ts`, `engine.ts` (ops, merge, rev) | Medium | silent divergence from the server, lost user intent | extend `tree.test.ts` / `engine.test.ts`         |
| IndexedDB schema (`idb.ts`)          | Medium | old snapshots on users' machines                    | bump the DB version; dropping a snapshot is safe |
| Reader API used by components        | Low    | local                                               | normal review                                    |
