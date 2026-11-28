# Overview

Part of the [Folio proposals](README.md).

## Summary

Folio is a self-hosted, Cloudflare-native place to **store, share, view and lightly edit** files, with a focus on artifacts that AI agents produce. The main interface is a **Rust CLI (`folio`)** that agents use to publish and manage files without a browser. The web UI is for people. They use it to view files, fill in forms and make small edits by hand.

Inkwell was a diagram dashboard with a heavy editor UI. Folio flips that priority. Agents write the content, the CLI moves it, and the web app presents it.

## Goals

1. **Agent-friendly CLI first.** Every operation in the web UI has a CLI equivalent. The CLI does not prompt, prints `--json` output, uses stable exit codes, works with stdin and stdout, and gives errors an agent can act on. See [cli.md](cli.md).
2. **Native source formats.** Each file is stored in a plain text format that agents already know (Markdown, Excalidraw JSON, draw.io XML, CSV, YAML, HTML). Editing means pull → edit locally → push. See [file-kinds.md](file-kinds.md).
3. **Sharing** of single files or folders by link, with view or edit permission and an optional expiry.
4. **Forms** that collect anonymous responses through a public link. The CLI can list and export the responses.
5. **Bundled agent skill.** The CLI embeds a `SKILL.md` and can install it, so any agent can learn to share artifacts with one command. See [agent-skill.md](agent-skill.md).
6. Keep the cheap, low-maintenance Cloudflare model: Worker + D1 + R2, one deploy. See [architecture.md](architecture.md).
7. A **small, consistent design system** (tokens first, then components) so the UI can be re-branded by swapping one file. See [design-system.md](design-system.md).

## Non-goals (v1)

- Real-time collaborative editing (CRDT/OT). Writes are last-write-wins ([architecture.md](architecture.md#writes)).
- Comments and review threads.
- Version history (revisions, diff, restore). A file has one current content. The trash is the only undo for deletes.
- CLI commands in the web UI. The UI never shows or copies `folio …` commands; the CLI documents itself (`--help`, the skill).
- Server-side rendering, thumbnails or format conversion.
- Formulas in sheets, XLSX import or export.
- Public sign-up. The instance is invite-only, as in Inkwell.
- Mobile-first UI. The UI should work on small screens but is designed for desktop.
- Offline sync or a `git`-like working copy. Pull and push are explicit.
- User-to-user ACLs. Each user owns a tree and shares through links.
- Full-text search of file contents. Search v1 covers names and descriptions only.
