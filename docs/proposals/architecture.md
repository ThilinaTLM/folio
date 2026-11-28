# Architecture

Part of the [Folio proposals](README.md).

```mermaid
flowchart LR
  subgraph Clients
    Web["Web SPA (SvelteKit)<br/>session cookie"]
    Guest["Guest via share link"]
  end
  Web -->|REST /api| W
  Guest -->|/s/:token, /api/public| W
  W["Cloudflare Worker (Hono)"] --> D1[("D1<br/>metadata,<br/>shares")]
  W --> R2[("R2<br/>file content,<br/>HTML assets")]
  W -->|ASSETS binding| SPA["Built SPA + draw.io assets"]
```

- **D1 holds the metadata and R2 holds the bytes**, as in Inkwell. Listings and path lookups never touch R2.
- **One Worker** serves the SPA, `/api/*`, `/raw/*` (sandboxed content) and `/s/*` (share landing pages). User content is also reachable on a separate hostname ([security.md](security.md)).
- The SPA is built by SvelteKit with `adapter-static` in SPA mode (fallback `index.html`) and served by the Worker's `ASSETS` binding. See [web-ui.md](web-ui.md).

## Repository layout

A pnpm workspace. `web/` comes first, because the design system is built before the server ([delivery-plan.md](delivery-plan.md)). The other packages follow in phase 1.

```
folio/
├── web/           SvelteKit (Svelte 5), adapter-static SPA, ui-sdk, plain CSS tokens   (phase 0)
├── shared/        TS package: kinds, Zod schemas (API DTOs), path utilities          (phase 1)
├── server/        Cloudflare Worker: Hono, Drizzle (D1), R2. wrangler.jsonc (dev+deploy) (phase 1)
├── docs/
│   ├── proposals/
│   └── brand/
└── package.json   pnpm workspace root (web, then shared, server)
```

## Writes

- **Last write wins.** There are no versions, no `If-Match` and no version history. A file has exactly one current content. Two people saving the same file at once is rare for this app, and the cost (one overwritten edit) is accepted to keep the API and UI simple.
- **Blobs are keyed by content hash:** `files/{id}/c/{sha256}`. A new content never overwrites the blob a reader may be streaming.
- **Write order.**
  1. If the content hash matches the current content, do nothing and report `unchanged`.
  2. `PUT` the new blob at `files/{id}/c/{sha256}` in R2.
  3. Update D1: `UPDATE files SET hash = …, size = …, updated_at = …, updated_by_… = … WHERE id = ?`.
  4. Delete the previous blob (best effort).
- **Orphans.** A failed write or a failed delete leaves an unreferenced blob. The daily cron removes blobs whose hash no longer matches their `files` row.

## Client cache and optimistic writes

The SPA keeps a cache that is quick to read, and the server holds the only real copy. This is **not** local-first: the
client has no offline queue, no merge and no conflict resolution ([overview.md](overview.md#non-goals)). The goal is a
canvas that reacts instantly, with few requests.

```mermaid
flowchart LR
  S["Server snapshot<br/>(GET /api/tree, rev N)"] --> V["View = apply(pending, snapshot)"]
  P["Pending ops<br/>(FIFO write queue)"] --> V
  V --> UI[Canvas and sheets]
  UI -->|mutation| P
  P -->|send in order| API["/api"]
  API -->|ok: entity + Folio-Tree-Rev| S
  API -->|error: drop op, toast| P
```

- **One tree.** `GET /api/tree` returns the signed-in user's whole non-trashed tree as metadata (folders, files, active
  share markers), never content. Its `ETag` is the user's tree revision (`users.tree_rev`, [data-model.md](data-model.md)).
  Path resolution, listings, sorting, pins, Recent and search (names and descriptions) all run on the client from this
  tree, so moving around the canvas makes no requests.
- **Revalidation** sends `If-None-Match`, so an unchanged tree costs a `304`. It runs at boot, on `visibilitychange` to
  visible, every 60 s while visible, and after any failed write. If the tree changed, the new snapshot replaces the old
  one and the pending ops are replayed on top.
- **The view is derived.** The UI shows `apply(pending, snapshot)`. Rollback is just dropping an op, so no op needs
  its own undo code, and a refetch while ops are in flight cannot lose them.
- **Optimistic writes:** create folder or file, rename, move, copy, pin, folder metadata, trash, restore and empty
  trash. The client checks first with the same rules as the server (name clash, folder cycle, size limit) and refuses
  locally when one fails. The server check remains the authority.
- **Client-generated IDs.** Creates send their own `id` (ULID with the right prefix), so later ops can refer to an
  item before the server confirms it. The server validates the format and returns `409 id_conflict` on reuse.
- **Write queue.** Tree ops go to the server one at a time, in order. A reply carries the entity and the
  `Folio-Tree-Rev` header. If the new rev is exactly the known rev + 1, the entity is merged into the snapshot and the
  known rev advances, so the next revalidation is still a `304`. Any gap (another tab, device or guest wrote) marks
  the snapshot stale and triggers a refetch.
- **Failure.** The op is dropped, the view reverts, and a toast names the error (`name_conflict`, `not_found`, offline,
  …). Later ops that depended on it fail on the server in the same way. `beforeunload` warns while the queue is not
  empty. Ops are never persisted, so nothing replays after a reload.
- **Not optimistic:** content uploads and saves (they show progress), creating or editing shares (the token comes
  from the server), auth, invites and admin. A failed **content save never reverts the editor**: the text stays, and
  the save state shows "failed, retry".
- **Content cache.** File content is fetched on open and kept in an in-memory LRU (about 50 MiB). `GET …/content`
  sends `Cache-Control: private, no-cache` with the hash as its `ETag`, so reopening a file costs a `304`, or nothing
  while the cached hash still matches the tree. Hovering or focusing a file node prefetches files under 1 MiB.
- **Persistence.** The last tree snapshot is stored in IndexedDB under the user's ID, so a reload paints at once and
  then revalidates. Content is never stored in IndexedDB. Logout, a `401` or a different user clears it.
- **Public share views** use the same model in memory only, built from `GET /api/public/:token`, with no IndexedDB.
- **Size.** A full tree is about 250 bytes per item before gzip, so 10k items is about 2.5 MB raw and much less on the
  wire. If trees grow past that, add a `?since=<rev>` delta with tombstones; the client model does not change.
