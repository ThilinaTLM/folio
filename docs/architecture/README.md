# Folio architecture

Folio is a self-hosted, Cloudflare-native place to store, share, view and lightly edit files, aimed at artifacts AI
agents produce. It is one Worker (Hono) with D1 for metadata and R2 for bytes, plus a SvelteKit SPA. It is
single-instance and invite-only, with one production deployment (`folio.tlmtech.dev`). It is designed for desktop
browsers and works on small screens.

```mermaid
flowchart LR
  Web["SPA<br/>cookie session"] -->|/api| W
  Guest["Guest"] -->|/s/:token, /api/public| W
  CLI["folio CLI<br/>Bearer folt_… or share link"] -->|/api, /api/public| W
  Frame["sandboxed iframe / img / video"] -->|signed /raw/t/…| UC["same Worker on the user-content host"]
  W["Worker (Hono)"] --> D1[("D1: users, tree, shares")]
  W --> R2[("R2: content, bundle assets")]
  W -->|ASSETS| SPA["web/dist + draw.io + Excalidraw assets"]
  UC --> R2
```

## Pages

| Page                                   | Read when you are…                                                       |
| -------------------------------------- | ------------------------------------------------------------------------ |
| [glossary.md](glossary.md)             | meeting a Folio term (bundle, tree revision, island, `sheet` vs `Sheet`) |
| [data.md](data.md)                     | touching the schema, migrations, R2 keys, write paths, trash or kinds    |
| [security.md](security.md)             | touching auth, shares, raw serving, CSP, CSRF or limits                  |
| [client-cache.md](client-cache.md)     | touching `web/src/lib/store` or how the UI reads and writes              |
| [canvas.md](canvas.md)                 | adding or changing a screen, window, island, menu or overlay             |
| [design-system.md](design-system.md)   | writing CSS, adding tokens, icons or styled components                   |
| [development.md](development.md)       | changing CI, build, deploy, Wrangler config or the toolchain             |
| [cli.md](cli.md)                       | touching the `folio` CLI, its bundled skill, API tokens or CLI releases  |

Code-level docs: `web/src/lib/app/README.md` (routes, store API, shortcuts), `web/src/lib/store/README.md` (store
modules), `web/src/lib/design/showcase/README.md`, `shared/README.md`. User and ops docs:
[user guide](../user-guide.md), [deploy guide](../deploy.md).

## Packages

| Package   | Owns                                                                                  | Must not contain                                     |
| --------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `shared/` | the contract: kinds, limits, name and path rules, IDs, error codes, Zod API schemas, and its export to `cli/contract.json` | runtime code for one side; Worker or DOM APIs        |
| `server/` | routes, D1 schema and migrations, R2 services, auth, raw serving, cron, SPA shell/CSP | UI concerns; imports from `web/`                     |
| `web/`    | the SPA: canvas kit, screens, viewers, client cache, design system                    | direct `/api` calls outside `lib/store`; server imports |
| `cli/`    | the `folio` CLI in Rust (an optional second client), its bundled agent skill, `contract.json` (generated) | hand-written copies of shared constants; npm publishing |

## Principles

Ordered by priority; earlier wins on conflict.

1. **Never lose or expose user data.** _Why:_ it is a store for other people's files and links.
2. **User content never runs on the app origin.** _Why:_ uploaded HTML runs scripts; isolation is the only safe
   default ([security.md](security.md)).
3. **The server holds the only real copy, and writes are last-write-wins.** _Why:_ no versions or conflict handling
   keeps the API, client and UI simple; the cost (a rare overwritten edit) is accepted.
4. **Store files in their native source format.** Markdown, Excalidraw JSON, draw.io XML, CSV and HTML upload as they
   are and download unchanged. _Why:_ agents already speak these formats.
5. **Stay on the cheap Cloudflare model:** one Worker, D1, R2, one deploy, Wrangler only. _Why:_ low cost and low
   maintenance for a self-hosted app.
6. **Content first, chrome only while it applies** ([canvas.md](canvas.md)). _Why:_ users arrive, look and act.
7. **One token source, semantic tokens only** ([design-system.md](design-system.md)). _Why:_ re-branding is one file.

## Change risk

| Area                                                                                  | Risk   | Page                                   |
| ------------------------------------------------------------------------------------- | ------ | -------------------------------------- |
| D1 schema and migrations, R2 key layout, `tree_rev` bumps, purge                      | High   | [data.md](data.md)                     |
| Raw serving, sandbox and app CSP, sessions, CSRF, share permissions                   | High   | [security.md](security.md)             |
| `wrangler.jsonc`, CI deploy order                                                     | High   | [development.md](development.md)       |
| `shared/` schemas, client cache engine, IndexedDB snapshot                            | Medium | [client-cache.md](client-cache.md)     |
| Canvas, windows, viewers, styling                                                     | Low    | [canvas.md](canvas.md), [design-system.md](design-system.md) |

Low-risk areas are meant to change: improve them freely.

## Decision checklist

- Does a new write that changes the tree bump `tree_rev` in the same batch?
- Is the migration additive, so the old Worker still works during deploy?
- Can any user-supplied content now reach the app origin, or run without the sandbox?
- Does a new endpoint follow CSRF, return 404 rather than 403 for share misses, and respect the size limits?
- Is the request and response shape defined in `shared/` and used by both sides?
- Does the client mirror a new server check with the same error code?
- Does new UI use the canvas kit and semantic tokens, and has it got a scene on `/design/screens`?

## Settled directions

Do not reintroduce these without a proposal in `docs/proposals/` that the user accepts:

- Real-time collaboration (CRDT/OT), version history, `If-Match`, comments.
- Local-first or offline sync.
- An MCP server, WebMCP, OAuth, or publishing the CLI to npm. Agents use the `folio` CLI and its bundled skill
  ([cli.md](cli.md)); the web UI does not advertise, serve or set up the CLI.
- Public sign-up, user-to-user ACLs, tags.
- Full-text search of content, server-side rendering, thumbnails, format conversion, sheet formulas, XLSX.
- A sidebar, top bar, page headers, centred dialogs or tables in windows.
- Tailwind, shadcn, or third-party font CDNs. Terraform, or a second infrastructure config.

## Freedom

Anything not marked MUST is a default. Improve it when you can say why, and record the reason on the relevant page.
