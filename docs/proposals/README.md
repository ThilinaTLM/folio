# Folio proposals

- **Status:** Draft
- **Date:** 2026-11-28
- **Supersedes:** Inkwell (`~/Projects/inkwell`), used as a reference only. No code or data migration.

Folio is a self-hosted, Cloudflare-native (Worker + D1 + R2, deployed with Terraform) place to store, share, view, lightly edit and comment on files, with a focus on artifacts that AI agents produce. The main interface is a Rust CLI (`folio`). The web UI is a SvelteKit SPA built on ui-sdk and a small design system. It is for people who view, review, comment, fill in forms and make small edits.

## Documents

| Document | Contents |
|---|---|
| [overview.md](overview.md) | Summary, goals, non-goals |
| [folders.md](folders.md) | Folders: organizing, metadata, pins, README, trash, CLI and UI |
| [file-kinds.md](file-kinds.md) | Kinds, sheet, form YAML, HTML, templates |
| [architecture.md](architecture.md) | Components, repo layout, concurrency and revisions |
| [infrastructure.md](infrastructure.md) | Terraform and deployment |
| [data-model.md](data-model.md) | D1 tables, paths, trash, comment anchors |
| [api.md](api.md) | HTTP API sketch |
| [cli.md](cli.md) | The `folio` CLI |
| [agent-skill.md](agent-skill.md) | The bundled `SKILL.md` |
| [web-ui.md](web-ui.md) | Web stack and screens |
| [design-system.md](design-system.md) | Tokens, theming, ui-sdk styling, brand direction |
| [security.md](security.md) | Auth, sandboxing, hardening |
| [delivery-plan.md](delivery-plan.md) | Phases and exit criteria |
| [open-questions.md](open-questions.md) | Open and proposed decisions |

Brand: **Playful** ([design-system.md](design-system.md#brand-direction)).
