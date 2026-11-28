# Architecture

Part of the [Folio proposals](README.md).

```mermaid
flowchart LR
  subgraph Clients
    CLI["folio CLI (Rust)<br/>Bearer token"]
    Agent["AI agent<br/>+ bundled SKILL.md"] --> CLI
    Web["Web SPA (SvelteKit)<br/>session cookie"]
    Guest["Guest via share link"]
  end
  CLI -->|REST /api| W
  Web -->|REST /api| W
  Guest -->|/s/:token, /api/public| W
  W["Cloudflare Worker (Hono)"] --> D1[("D1<br/>metadata, comments,<br/>responses, tokens")]
  W --> R2[("R2<br/>file content, revisions,<br/>HTML assets")]
  W -->|ASSETS binding| SPA["Built SPA + draw.io assets"]
```

- **D1 holds the metadata and R2 holds the bytes**, as in Inkwell. Listings and path lookups never touch R2.
- **One Worker** serves the SPA, `/api/*`, `/raw/*` (sandboxed content) and `/s/*` (share landing pages). User content is also reachable on a separate hostname ([security.md](security.md)).
- The SPA is built by SvelteKit with `adapter-static` in SPA mode (fallback `index.html`) and served by the Worker's `ASSETS` binding. See [web-ui.md](web-ui.md).

## Repository layout

A pnpm workspace. `web/` comes first, because the design system is built before the server ([delivery-plan.md](delivery-plan.md)). The other packages are added in later phases.

```
folio/
├── web/           SvelteKit (Svelte 5), adapter-static SPA, ui-sdk, plain CSS tokens   (first)
├── shared/        TS package: kinds, Zod schemas (form, API DTOs), path utilities      (later)
├── server/        Cloudflare Worker: Hono, Drizzle (D1), R2. Bundled with esbuild      (later)
├── cli/           Rust crate, binary `folio`                                           (later)
├── infra/         Terraform (Cloudflare provider v5): D1, R2, Worker, domain, cron     (later)
├── skill/         SKILL.md (+ references), embedded into the CLI at build time         (later)
├── docs/
│   ├── proposals/
│   └── brand/
├── package.json   pnpm workspace root (web, then shared, server)
└── Cargo.toml     Rust workspace (cli)
```

## Concurrency and revisions

- **Optimistic concurrency.** Every file has an integer `version`. Writes send `If-Match: <version>`, and a mismatch returns `409` with the current version.
- **Blobs are keyed by version:** `files/{id}/v/{n}`. A blob is never overwritten.
- **Write order.**
  1. If the content hash matches the current content, do nothing and return the current version. No-op pushes create no revisions.
  2. `PUT` the new blob at `files/{id}/v/{n+1}` in R2.
  3. Run a conditional update in D1: `UPDATE files SET version = n+1, size = …, hash = … WHERE id = ? AND version = n`.
  4. If no row changed, another writer won. Return `409` with the current version.
- **Orphans.** A failed or lost write leaves an unreferenced blob. The daily cron removes blobs that have no matching `files.version` or `revisions` row.
- **Revisions need no copy.** The old blob is already at its own key, so a revision is just a `revisions` row. The R2 binding has no copy operation, and none is needed. Restoring a revision writes its blob as a new version (a `PUT` of the same bytes under the new key).
- **Retention:** the last 50 revisions or 90 days. The cron deletes older blobs.
