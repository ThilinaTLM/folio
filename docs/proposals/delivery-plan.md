# Delivery plan

Part of the [Folio proposals](README.md).

| Phase | Scope | Exit criteria |
|---|---|---|
| **0. Design system** | pnpm workspace with `web/` (SvelteKit, adapter-static SPA, ui-sdk), `tokens.css`, self-hosted fonts, styled core ui-sdk components, `/design` overview pages, Playful brand ([design-system.md](design-system.md#brand-direction)), folder icon and folder-view pattern | pnpm monorepo; `web/` package; `tokens.css`; `/design` overview pages; styled core ui-sdk components; light/dark working |
| **1. Skeleton** | Add `shared/`, `server/`, Terraform `infra/`, dev-only wrangler config, migration step, CI (lint, test, build, `cargo test`, `terraform validate`) | `pnpm dev` runs locally; `terraform apply` deploys the SPA to the domain |
| **2. Core server + CLI** | Auth, tokens, folders ([folders.md](folders.md): metadata, pins, subtree trash), files (all kinds as raw content), revisions, trash, path resolution; CLI login/ls/cat/pull/push/write/mkdir/mv/rm/folder set/pin/history/restore; web folder browser | An agent can publish and update files end-to-end with the CLI alone |
| **3. Sharing + skill** | Shares API, public endpoints, signed `/raw` paths and user-content hostname, `/s/:token` viewer for all kinds, `folio share`, `folio skill install` | An agent creates an artifact and hands a working link to a person |
| **4. Comments** | Comments API + CLI (`--since`, `wait`) + web panel; line and cell anchors; guest comments via share | A reviewer comments in the web UI, and the agent reads and resolves the comments in the CLI |
| **5. Editors** | Markdown, Excalidraw (React island), draw.io, sheet grid, HTML source editing in the web UI | A person can make a small fix by hand |
| **6. Forms** | Schema, validation, builder, public fill page, responses API, `folio form responses` | Create a form in the CLI, share it, collect responses, export them as CSV |
| **7. Polish** | Revisions diff UI, search, admin, releases (binaries), docs | v1.0 |

Phases 2–4 are the core value. The work streams can run in parallel once `shared/` (the Zod schemas and DTOs) and the [API sketch](api.md) are fixed: server, CLI and web each depend only on the contract. The design system comes first so every later screen uses the same tokens.
