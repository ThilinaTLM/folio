# Architecture (as built)

This describes what the code does today. The _why_ is in the [proposals](proposals/README.md); differences are listed at
the end.

```mermaid
flowchart LR
  Web["SPA (SvelteKit)<br/>cookie session"] -->|/api| W
  Guest["Guest"] -->|/s/:token, /api/public| W
  Frame["iframe / img / video"] -->|signed /raw/t/…| UC["Worker on the user-content host"]
  W["Worker (Hono)"] --> D1[("D1: metadata, shares, users")]
  W --> R2[("R2: file bytes, HTML assets")]
  W -->|ASSETS| SPA["web/dist + draw.io + Excalidraw assets"]
  UC --> R2
```

## Packages

- **`shared/`**: the contract. File kinds and templates, size limits, name and path rules, ID prefixes (`d_` folders,
  `f_` files, `i_` invites…), error codes (`errors.ts`) and the Zod schemas for every request and response (`api.ts`).
  Server and web both import it.
- **`server/`**: one Worker. `src/index.ts` mounts `/api/{auth,me,tree,folders,files,trash,shares,public,admin}` and
  `/raw`, adds security headers, serves the SPA through the `ASSETS` binding (`routes/shell.ts`, which injects the CSP
  nonce and serves `/drawio/*`), and runs a daily cron (`0 4 * * *`) that purges old trash and orphaned blobs
  (`services/purge.ts`). Drizzle schema in `src/db/schema.ts`, migrations in `server/migrations/`.
- **`web/`**: SvelteKit with `adapter-static`. `lib/canvas` is the window manager and kit (graph, sheets, islands);
  `lib/app` holds the screens, dialogs, viewers and shortcuts; `lib/store` is the client cache.

## Data and storage

- D1 holds users, sessions' owners, invites, folders, files and shares. Each user owns one tree. R2 holds bytes.
- File content is keyed by hash: `files/{id}/c/{sha256}`. A save uploads the new blob, updates D1, then deletes the old
  blob best effort; the cron removes orphans. Writes are last-write-wins (no versions).
- HTML bundles store a manifest as content and each asset at `files/{id}/assets/{sha256}`. The browser uploads only
  missing assets (`PUT /api/files/:id/assets/:sha256`, `POST …/assets/missing`) and then commits (`PUT …/bundle`). A small
  `.zip` can be sent whole and unzipped server-side (limit `MAX_ZIP_UPLOAD_BYTES`).
- Every tree mutation bumps the owner's `tree_rev` and the reply carries `Folio-Tree-Rev`.
- Limits (per-file 25 MiB, bundle 100 MiB, zip upload 20 MiB) come from Worker vars and are sent in `GET /api/me`.

## Auth

- Login sets a signed, HttpOnly session cookie (30 days). Writes require the `X-Folio-Client` header (CSRF defence).
- Accounts are invite-only. An admin creates an invite and gets a one-time link (`/invite/<token>`); the public
  `GET /api/auth/invite/:token` shows the invite details and `POST /api/auth/accept-invite` creates the account. Only a
  hash of the token is stored. Login, invite and password change are rate limited with the `RATE_LIMITER` binding.
- On an empty `users` table, the first login with `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` creates the admin.
- Admin endpoints (`/api/admin`): list users and invites, create and revoke invites, change a user's role, remove a user.
  The last admin cannot be demoted or removed (`409 last_admin`).

## Content serving and sharing

- **User content** is served from a separate origin (`USERCONTENT_ORIGIN`) under `/raw/t/<signed>/…`. The signed path
  covers the file, content hash and expiry (about 10 minutes, from `POST /api/files/:id/raw-url`) and replaces cookies.
  HTML and SVG get `Content-Security-Policy: sandbox allow-scripts …` without `allow-same-origin`; other files are
  attachments unless shown as images, video or PDF. The app CSP allows that origin in `img-src`, `media-src` and
  `frame-src`.
- **Shares** are tokens (`/s/<token>`, API `/api/public/:token`) on a file or folder with `view` or `edit` permission and
  an optional expiry. `edit` allows saving content and creating or deleting files and folders inside the share.
  Public pages use the same client model as the app, in memory only.
- Folder zip download: `GET /api/folders/:id/zip`.

## Trash

Deleting trashes an item (a folder with everything in it, as one batch). `POST /api/trash/:id/restore` restores;
`DELETE /api/trash/:id` permanently deletes one item (blobs deleted best effort); `DELETE /api/trash` empties the
trash. The cron purges items trashed more than 30 days ago. Shares on purged items are deleted.

## Client cache

`GET /api/tree` returns the whole non-trashed tree (metadata only) with the revision as `ETag`. The client resolves
paths, listings, Recent and search locally. The view is `snapshot + pending ops`; writes go through a FIFO queue,
merge when the returned rev is exactly known + 1, and otherwise trigger a refetch. A failed op is dropped and a toast
explains. The snapshot is kept in IndexedDB per user; content is only in an in-memory LRU. Details:
[`web/src/lib/store/README.md`](../web/src/lib/store/README.md).

## Web UI

The folder graph is the home screen. Sheets (windows) are chosen by URL in `lib/canvas/views.ts` (`/recent`,
`/shared`, `/trash`, `/settings`, `/admin`, a file path…) and every URL lands on `routes/(app)/[...rest]`. Viewers and
editors in `lib/app/viewers`: Markdown (CodeMirror + preview), CSV grid, HTML (sandboxed iframe, source editor),
Excalidraw (React island, lazy), draw.io (self-hosted webapp in an iframe). Shortcuts are registered in one place
(`lib/app/shortcuts.ts`). The app runs under a strict, nonce-only CSP; the measures it needs (no inline styles from
markup, KaTeX/Mermaid output set through CSSOM) are in the app README. See [`web/src/lib/app/README.md`](../web/src/lib/app/README.md) and
[AGENTS.md](../AGENTS.md).

## Differences from the proposals

- The repo has no `docs/brand/` directory.
- `pnpm seed` (`web/scripts/seed.mjs`) fills a local Worker with sample content through the API.
- Added after the proposals: permanent delete of a single trashed item, `GET /api/auth/invite/:token`, and changing a
  user's role with the `last_admin` guard.
- draw.io assets are downloaded at build time (`web/scripts/fetch-drawio-assets.mjs`) rather than committed.
