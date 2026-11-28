# HTTP API (sketch)

Part of the [Folio proposals](README.md). Concurrency rules: [architecture.md](architecture.md). Auth and hardening: [security.md](security.md).

Everything is JSON unless noted. Errors look like `{ "error": { "code": "version_conflict", "message": "…", "details": {…} } }`. Authentication uses a session cookie (web) or `Authorization: Bearer fol_…` (CLI). State-changing requests with a cookie must pass the CSRF check.

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`, `POST /api/auth/accept-invite` |
| Tokens | `POST /api/auth/token` (email+password → token, used by `folio login`), `GET/POST/DELETE /api/tokens` |
| Paths | `GET /api/resolve?path=`, `GET /api/ls?path=&recursive=&kind=`, `GET /api/search?q=` (names and descriptions) |
| Folders | `POST /api/folders` (`{path, parents}` or `{parent_id, name}`), `PATCH /api/folders/:id` (rename/move, cycle check), `DELETE /api/folders/:id` |
| Files | `POST /api/files?path=&kind=` (raw body = content), `GET /api/files/:id`, `GET /api/files/:id/content` (ETag = version), `PUT /api/files/:id/content` (If-Match, `X-Folio-Message`; no-op if the hash is unchanged), `PATCH /api/files/:id` (rename must keep the kind), `DELETE /api/files/:id[?permanent=1]`, `POST /api/files/:id/copy` |
| HTML bundles | `PUT /api/files/:id/assets/:sha256` (one asset, content-hashed, idempotent), `POST /api/files/:id/assets/missing` (`{hashes}` → hashes not yet stored), `PUT /api/files/:id/bundle` (`application/json` manifest commit, If-Match; fails with the missing hashes), `PUT /api/files/:id/bundle` with `application/zip` (server-side unzip, small web uploads only) |
| Revisions | `GET /api/files/:id/revisions`, `GET /api/files/:id/revisions/:v/content`, `POST /api/files/:id/revisions/:v/restore` |
| Trash | `GET /api/trash`, `POST /api/trash/:id/restore`, `DELETE /api/trash` |
| Shares | `GET /api/shares[?target=]`, `POST /api/shares` (with `reuse`, returns an existing matching share), `PATCH /api/shares/:id`, `DELETE /api/shares/:id` |
| Comments | `GET /api/files/:id/comments[?since=<cursor>]`, `GET /api/files/:id/comments/wait?since=&timeout=` (long poll), `POST /api/files/:id/comments`, `PATCH /api/comments/:id` (body, resolved), `DELETE /api/comments/:id` |
| Forms | `POST /api/forms/validate`, `PATCH /api/files/:id/state` (open/closed), `GET /api/files/:id/responses[?format=csv]`, `DELETE /api/files/:id/responses/:rid` |
| Public (share token) | `GET /api/public/:token` (share + target metadata, tree for folders), `GET /api/public/:token/files/:id/content`, `PUT …/content` (edit), `POST …/files` (folder edit shares), `GET/POST …/comments` (comment+), `POST …/responses` (forms) |
| Raw (sandboxed) | `POST /api/files/:id/raw-url` and `POST /api/public/:token/files/:id/raw-url` return a short-lived signed URL; `GET /raw/t/<signed>/*` serves the content on the user-content hostname. No cookies. |
| Admin | `GET /api/admin/users`, `POST /api/admin/invites`, `DELETE /api/admin/users/:id` |

The share link `https://<host>/s/<token>` opens the SPA's shared view. Folder shares can be browsed with `/s/<token>/<path>`.
