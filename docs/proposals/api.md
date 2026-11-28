# HTTP API (sketch)

Part of the [Folio proposals](README.md). Concurrency rules: [architecture.md](architecture.md). Auth and hardening: [security.md](security.md).

Everything is JSON unless noted. Errors look like `{ "error": { "code": "name_conflict", "message": "…", "details": {…} } }`. Authentication uses a session cookie; there are no API tokens. State-changing requests must pass the CSRF check. Every upload or save is subject to the size limits in [security.md](security.md#limits): over-limit bodies fail with `413 file_too_large` / `bundle_too_large` and `details: { limit, size }`.

The SPA reads through a client cache and writes optimistically ([architecture.md](architecture.md#client-cache-and-optimistic-writes)). Every request that changes the user's tree (folders, files, trash, shares, and guest writes through an edit share, which bump the owner's tree) returns the new revision in a `Folio-Tree-Rev` response header. `POST /api/folders` and `POST /api/files` accept a client-generated `id` (prefixed ULID); a malformed one is `400`, a reused one `409 id_conflict`.

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me` (includes the size limits), `POST /api/auth/accept-invite`, `GET /api/auth/invite/:token` (unauthenticated, rate limited; `{email, note, invited_by_name, expires_at}`, or `404 invite_invalid` if unknown, expired or accepted) |
| Tree | `GET /api/tree` → `{ rev, folders, files, shares }` (the whole non-trashed tree as metadata; `shares` are active share markers without tokens). `ETag` = `rev`; `If-None-Match` → `304`. Paths, listings and search (names and descriptions) are resolved on the client from it |
| Folders | `POST /api/folders` (`{id?, parent_id, name}`), `PATCH /api/folders/:id` (rename/move, cycle check), `DELETE /api/folders/:id` |
| Files | `POST /api/files?id=&folder_id=&name=&kind=` (raw body = content), `GET /api/files/:id`, `GET /api/files/:id/content` (`ETag` = content hash, `Cache-Control: private, no-cache`), `PUT /api/files/:id/content` (last write wins; no-op if the hash is unchanged), `PATCH /api/files/:id` (rename must keep the kind), `DELETE /api/files/:id[?permanent=1]`, `POST /api/files/:id/copy` |
| HTML bundles | `PUT /api/files/:id/assets/:sha256` (one asset, content-hashed, idempotent), `POST /api/files/:id/assets/missing` (`{hashes}` → hashes not yet stored), `PUT /api/files/:id/bundle` (`application/json` manifest commit; fails with the missing hashes), `PUT /api/files/:id/bundle` with `application/zip` (server-side unzip, small web uploads only) |
| Trash | `GET /api/trash`, `POST /api/trash/:id/restore`, `DELETE /api/trash/:id` (delete one trashed item forever: a file, or a folder with its batch; `204`), `DELETE /api/trash` |
| Shares | `GET /api/shares[?target=]`, `POST /api/shares` (with `reuse`, returns an existing matching share), `PATCH /api/shares/:id`, `DELETE /api/shares/:id` |
| Public (share token) | `GET /api/public/:token` (share + target metadata, tree for folders), `GET /api/public/:token/files/:id/content`, `PUT …/content` (edit), `POST …/files` (folder edit shares) |
| Raw (sandboxed) | `POST /api/files/:id/raw-url` and `POST /api/public/:token/files/:id/raw-url` return a short-lived signed URL; `GET /raw/t/<signed>/*` serves the content on the user-content hostname. No cookies. |
| Admin | `GET /api/admin/users`, `POST /api/admin/invites`, `PATCH /api/admin/users/:id` (`{role}` → user; `409 last_admin` when demoting the last admin), `DELETE /api/admin/users/:id` |

The share link `https://<host>/s/<token>` opens the SPA's shared view. Folder shares can be browsed with `/s/<token>/<path>`.
