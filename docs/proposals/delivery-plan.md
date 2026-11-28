# Delivery plan

Part of the [Folio proposals](README.md).

| Phase | Scope | Exit criteria |
|---|---|---|
| **0. Design system** | pnpm workspace with `web/` (SvelteKit, adapter-static SPA, ui-sdk), `tokens.css`, self-hosted fonts, styled core ui-sdk components, `/design` overview pages, Playful brand ([design-system.md](design-system.md#brand-direction)), folder icon and folder-view pattern | pnpm monorepo; `web/` package; `tokens.css`; `/design` overview pages; styled core ui-sdk components; light/dark working |
| **1. Skeleton** | Add `shared/`, `server/`, Terraform `infra/`, dev-only wrangler config, migration step, CI (lint, test, build, `cargo test`, `terraform validate`) | `pnpm dev` runs locally; `terraform apply` deploys the SPA to the domain |
| **2. Core server + CLI** | Auth, tokens, folders ([folders.md](folders.md): metadata, pins, subtree trash), files (all kinds as raw content), trash, path resolution; CLI login/ls/cat/pull/push/write/mkdir/mv/rm/folder set/pin; web folder browser | An agent can publish and update files end-to-end with the CLI alone |
| **3. Sharing + skill** | Shares API, public endpoints, signed `/raw` paths and user-content hostname, `/s/:token` viewer for all kinds, `folio share`, `folio skill install` | An agent creates an artifact and hands a working link to a person |
| **4. Editors** | Markdown, Excalidraw (React island), draw.io, sheet grid, HTML source editing in the web UI | A person can make a small fix by hand |
| **5. Forms** | Schema, validation, builder, public fill page, responses API, `folio form responses` | Create a form in the CLI, share it, collect responses, export them as CSV |
| **6. Polish** | Search, admin, releases (binaries), docs; a UX pass over every screen (empty, loading and error states, keyboard, small screens) | v1.0 |

Phases 2–3 are the core value. The work streams can run in parallel once `shared/` (the Zod schemas and DTOs) and the [API sketch](api.md) are fixed: server, CLI and web each depend only on the contract. The design system comes first so every later screen uses the same tokens.
