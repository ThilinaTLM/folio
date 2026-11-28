# Open questions

Part of the [Folio proposals](README.md).

## Open

1. **Tags across folders:** are folders, pins and search enough, or do we want tags in v1? Proposed: no tags in v1 ([folders.md](folders.md)).
2. **Domain**, e.g. `folio.tlmtech.dev`, plus a user-content hostname such as `folio-usercontent.tlmtech.dev`. Should it share Inkwell's Cloudflare account or get a new D1 and R2? Where should Terraform state live: an R2 backend, or HCP Terraform?
3. **Distribution:** only `cargo install --git` and GitHub Releases, or also Homebrew and npm wrappers?
4. **Migrations:** `wrangler d1 migrations apply --remote` or a custom runner ([infrastructure.md](infrastructure.md))?

## Decided

- **Brand direction:** **Playful** ([design-system.md](design-system.md#brand-direction)).
- **Folders** are first-class, with metadata, pins and READMEs ([folders.md](folders.md)).
- **No comments.** No threads, anchors or `comment` share permission. Shares are `view` or `edit`.
- **No versioning.** No revisions, history, diff or restore, and no `version`/`If-Match`. Writes are last-write-wins ([architecture.md](architecture.md#writes)).
- **No CLI commands in the web UI.** No "copy CLI command" affordances, CLI snippets or agent setup page. The CLI and skill document themselves.

## Proposed answers (confirm or change)

- **Multi-user scope / ACLs:** **none in v1**. Each user owns a tree and shares through links.
- **`folio push` of a directory without `index.html`:** mirror it as a folder tree with `push -r`. **Yes, without deletions.** A `--delete` flag can come later ([cli.md](cli.md)).
