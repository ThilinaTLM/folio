# Project docs and scratch notes

## Layout

```
/projects/<name>/
  docs/            # durable docs: README.md, architecture.md, decisions/
  diagrams/        # .excalidraw and .drawio files
  notes/           # meeting notes, research
/scratch/          # throwaway notes and drafts you want to keep in My Files
```

- One folder per project under `/projects`, named in lowercase with hyphens: `/projects/acme-web`.
- Put a `README.md` at `/projects/<name>/docs/README.md` that links the other docs with relative links.
- Use `/scratch` for anything temporary. Name files with a date prefix: `2026-12-01-api-ideas.md`. Clean up with `folio rm`.
- File names: lowercase, hyphens, the right extension (`.md`, `.excalidraw`, `.drawio`). No `/` in names. Keep one topic per file.
- Link between docs with relative paths (`[design](./design.md)`). Embed diagrams as Mermaid when possible, or link the `.excalidraw`/`.drawio` file.

## Keeping repo docs in Folio

```sh
folio sync ./docs /projects/acme/docs --dry-run
folio sync ./docs /projects/acme/docs
```

- `sync` is **one-way**: the local directory is the source. Remote edits made in the web UI are overwritten by the next sync of the same file, so treat the repo as the source of truth for synced folders.
- Without `--delete`, remote files that are missing locally stay. With `--delete` they go to the trash. Always `--dry-run` first.
- Re-running is safe. Unchanged files are skipped.

## Descriptions and pinning

Descriptions and pins are set in the web UI (the CLI doesn't change them). Tell the user if a folder should be pinned or described.

## Sharing: file or folder?

- For a one-off share of a doc or diagram, don't file it here: `folio share /tmp/x.md` (quick share, no folder to pick). Docs that belong to the project live in the layout above; share them with `folio push … --share` or `folio share <folio-path>`.
- Share a **folder** when readers need several linked docs (relative links and images work inside a shared folder): `folio share /projects/acme/docs`.
- **View** link (default): read only. Prefer it. **Edit** link (`--edit`): anyone with it can change the content, so use it only when the user asks for collaboration, and say so when giving it out.
- Set an expiry for anything sensitive or temporary: `--expires 7d`. Use `--label` to say who it is for, so the user can find it with `folio shares`.
- Revoke with `folio unshare <id>`. Never put secrets in shared docs.
- Read tokens only see view links.
