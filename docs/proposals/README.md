# Folio proposals

- **Status:** Draft
- **Date:** 2026-11-28
- **Supersedes:** Inkwell (`~/Projects/inkwell`), used as a reference only. No code or data migration.

Folio is a self-hosted, Cloudflare-native (Worker + D1 + R2, deployed with Wrangler) place to store, share, view and lightly edit files, with a focus on artifacts that AI agents produce. The interface is a web UI: a SvelteKit SPA built on ui-sdk and a small design system, for people who upload, view, share and make small edits.

## Documents

| Document | Contents |
|---|---|
| [overview.md](overview.md) | Summary, goals, non-goals |
| [folders.md](folders.md) | Folders: organizing, metadata, pins, README, trash, UI |
| [file-kinds.md](file-kinds.md) | Kinds, sheet, HTML, templates |
| [architecture.md](architecture.md) | Components, repo layout, writes, client cache |
| [infrastructure.md](infrastructure.md) | Wrangler config and deployment |
| [data-model.md](data-model.md) | D1 tables, paths, trash |
| [api.md](api.md) | HTTP API sketch |
| [web-ui.md](web-ui.md) | Web stack and screens |
| [canvas.md](canvas.md) | The canvas interface: graph, windows, islands |
| [design-system.md](design-system.md) | Tokens, theming, ui-sdk styling, brand direction |
| [security.md](security.md) | Auth, sandboxing, hardening |
| [delivery-plan.md](delivery-plan.md) | Phases and exit criteria |
| [decisions.md](decisions.md) | Decisions |

Brand: **Quiet Paper** ([design-system.md](design-system.md#brand-direction)).
