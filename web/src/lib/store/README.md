# Client cache (`lib/store`)

Implements docs/architecture/client-cache.md (rules and rationale).

```
api.ts          fetch/XHR client: X-Folio-Client + cookies, error envelope -> ApiError, 401 -> clear + /login
map.ts          the only snake_case -> camelCase mapping (DTO -> Folder/FileItem/Share/...)
tree.ts         pure core: Tree, Op, applyOps (view = snapshot + pending), checkOp (local checks), mergeEffect, reconcileRev
engine.ts       snapshot + FIFO queue (ops and tasks), rev +1 merge vs gap refetch, revalidate; no Svelte, no network (injected)
transport.ts    Op -> HTTP request -> Effect on the snapshot
store.svelte.ts the signed-in store (runes): boot, session, optimistic writes, trash, content save, shares
reader.svelte.ts the read interface components use (listings, paths, search), over a Tree
public.svelte.ts the same model for /s/<token> (memory only, public endpoints)
idb.ts          IndexedDB snapshot per user (cleared on logout, 401, other user)
content.ts      in-memory LRU (50 MiB) by hash, ETag/304; content.svelte.ts: useText, useRawUrl
upload.svelte.ts drop/picker/paste, size check, folders, HTML bundles (per-asset flow), zip
endpoints.ts    typed wrappers for the non-optimistic calls (incl. API tokens: `listApiTokens/createApiToken/revokeApiToken`, cookie-only, not in the tree, no queue)
```

- **View** = `applyOps(snapshot, pending)`. A failed op is dropped (the view reverts), a toast names the error, and the tree is revalidated.
- **Revisions:** a reply with `Folio-Tree-Rev` = known + 1 merges its entity and advances; any gap keeps the entity but refetches.
- **Local checks** (name clash, cycle, kind on rename, size limit) refuse with the server's codes (`ApiError.local`).
- **Copy** shows descendants under temporary ids (`<newId>:<srcId>`) until the reply carries the real ones.
- Tests: `tree.test.ts`, `engine.test.ts`, `rawurl.test.ts` (`pnpm --filter web test`).
