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
  W["Cloudflare Worker (Hono)"] --> D1[("D1<br/>metadata,<br/>responses, tokens")]
  W --> R2[("R2<br/>file content,<br/>HTML assets")]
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

## Writes

- **Last write wins.** There are no versions, no `If-Match` and no version history. A file has exactly one current content. Two people saving the same file at once is rare for this app, and the cost (one overwritten edit) is accepted to keep the CLI, API and UI simple.
- **Blobs are keyed by content hash:** `files/{id}/c/{sha256}`. A new content never overwrites the blob a reader may be streaming.
- **Write order.**
  1. If the content hash matches the current content, do nothing and report `unchanged`.
  2. `PUT` the new blob at `files/{id}/c/{sha256}` in R2.
  3. Update D1: `UPDATE files SET hash = …, size = …, updated_at = …, updated_by_… = … WHERE id = ?`.
  4. Delete the previous blob (best effort).
- **Orphans.** A failed write or a failed delete leaves an unreferenced blob. The daily cron removes blobs whose hash no longer matches their `files` row.
