# Delivery plan

Part of the [Folio proposals](README.md).

| Phase | Scope | Exit criteria |
|---|---|---|
| **0. Design system** | pnpm workspace with `web/` (SvelteKit, adapter-static SPA, ui-sdk), `tokens.css`, self-hosted fonts, styled core ui-sdk components, `/design` overview pages, Quiet Paper brand ([design-system.md](design-system.md#brand-direction)), folder icon and folder-view pattern | pnpm monorepo; `web/` package; `tokens.css`; `/design` overview pages; styled core ui-sdk components; light/dark working |
| **1. Skeleton** | Add `shared/`, `server/`, `server/wrangler.jsonc`, migration step, CI (lint, test, build, migrate, `wrangler deploy`) | `pnpm dev` runs locally; `wrangler deploy` deploys the SPA to the domain |
| **2. Core server** | Auth, folders ([folders.md](folders.md): metadata, pins, subtree trash), files (all kinds as raw content), trash, `GET /api/tree` with `tree_rev`; the client cache store (snapshot + pending ops, write queue, rollback, IndexedDB snapshot) replacing the mock; the canvas folder graph with upload, download, drag and drop and context menus | A person can upload, organise and download files in the web UI; moving around the canvas makes no requests, and a rejected write reverts with a toast |
| **3. Sharing** | Shares API, public endpoints, signed `/raw` paths and user-content hostname, `/s/:token` read-only canvas and viewer for all kinds | A person uploads an artifact and hands a working link to someone else |
| **4. Editors** | Markdown, Excalidraw (React island), draw.io, sheet grid, HTML source editing in the web UI | A person can make a small fix by hand |
| **5. Polish** | Search, admin, docs; a UX pass over every screen (empty, loading and error states, keyboard, small screens) | Release |

Phases 2–3 are the core value. The work streams can run in parallel once `shared/` (the Zod schemas for the DTOs) and the [API sketch](api.md) are fixed: server and web each depend only on the contract. The design system comes first so every later screen uses the same tokens.
