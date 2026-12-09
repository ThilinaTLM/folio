---
name: folio
description: Use the `folio` CLI to publish and manage documents in Folio. Use it when the user wants to share a Markdown doc, draw a Mermaid, Excalidraw or draw.io diagram and give them a link, or keep project docs and scratch notes in Folio.
---

# Folio CLI

Folio is a personal file workspace with a web viewer. It stores Markdown, Excalidraw (`.excalidraw`) and draw.io (`.drawio`) files as they are and renders them in the browser. Markdown renders Mermaid and KaTeX. A share link lets someone open a file or folder without an account.

Use `folio --help` and `folio <command> --help` for flags. Add `--json` to any command for machine-readable output.

## Setup

```sh
folio login --url https://folio.example.com --token folt_xxx   # saves credentials
folio whoami                                                   # check who you are and the token scope
```

- The user creates a token in the web UI (Account, API tokens). It starts with `folt_` and is shown once.
- Without `login`, set `FOLIO_URL` and `FOLIO_TOKEN` in the environment.
- A **read** token can only `ls`, `cat`, `pull`, `shares`, `open`, and it sees only view links. A **write** token can do everything (quick share needs it). If a write command exits 3, ask the user for a write token.
- `folio logout` removes saved credentials. Never print or commit a token.

## Core loop: write, share

```sh
cat > /tmp/design.md <<'MD'
# Design
Some text and a diagram.
MD
folio share /tmp/design.md
```

1. Write the file locally in the right format (below).
2. `folio share <file>` uploads it to the built-in `/Quick Shares` folder and prints the link, then a line such as `created · expires 2027-01-08 (in 30 days)`. No folder to choose.
3. Tell the user the link and its expiry, as printed. With `--json` read `url` and `expires_at`; don't guess them.

- After editing the file, run `folio share` again with the same file name: the content is replaced and the link stays the same (its expiry restarts). Use a stable name per document.
- Quick Shares is one flat folder, so a generic name (`README.md`, `notes.md`) replaces an unrelated earlier share with that name. Give each document a distinctive name (`acme-auth-design.md`). If the output says `replaced` but you meant a new document, tell the user and re-share with a distinct name or `--new`.
- Links expire after 30 days by default; the files stay in `/Quick Shares`. `--expires 7d` or `--expires never` overrides.
- `--new` makes a separate copy (`design copy.md`) with its own link. `--edit` makes an edit link: only when the user asks for people to edit. `--label` names the link.
- A local folder works too: `folio share ./docs` uploads it (never deleting anything) and shares the folder.
- `folio shares --quick` lists the quick-share links.
- Folio checks the file is valid for its type (Markdown always passes, Excalidraw must be a valid JSON scene, draw.io must be XML). Fix validation errors (exit 4).
- A path that exists locally is always uploaded; `folio share --remote /path` shares something already in Folio.

To put a file in a specific place in My Files, or to keep project docs, use `folio push <file> <dest-folder>/ [--share]` instead (a trailing `/` means a folder; `--mkdir` creates missing folders; `--no-validate` skips the content check). Pushing to an existing path updates the file. `folio share <folio-path>` on something already in Folio prints its existing link; `--new` makes another.

## Choosing a format

| Need                                                                    | Format             | Extension     |
| ----------------------------------------------------------------------- | ------------------ | ------------- |
| Explanation, notes, specs, reports                                      | Markdown           | `.md`         |
| Flowchart, sequence, state, ER, Gantt, class diagram inside text        | Markdown + Mermaid | `.md`         |
| Freeform sketch, whiteboard, rough wireframe                            | Excalidraw         | `.excalidraw` |
| Precise architecture, network, UML or BPMN diagram with many connectors | draw.io            | `.drawio`     |

Default to Markdown with Mermaid: it is the shortest to write and easy to edit. Use Excalidraw or draw.io only when layout matters.

Start from a template: `folio skills get folio --ref templates/diagram.excalidraw` (also `templates/diagram.drawio`, `templates/doc.md`). Redirect the output to a file and edit it.

## Paths

- Paths are absolute and use `/`: `/projects/acme/docs/design.md`. The root is `/`.
- A trailing `/` on a destination means folder. Without it, `push` of one file to a new name renames it.
- Names can't contain `/`, and must be unique within a folder. Folio rejects invalid names with exit 4.
- Prefer lowercase, hyphenated names: `api-design.md`. See `references/project-docs.md`.

## Housekeeping

```sh
folio ls /projects -R            # list recursively
folio cat /projects/acme/docs/design.md
folio pull /projects/acme/docs/design.md ./design.md
folio mkdir -p /projects/acme/docs
folio mv /scratch/a.md /projects/acme/docs/a.md
folio cp /scratch/a.md /scratch/b.md
folio rm /scratch/old.md         # moves to trash, the user can restore it
folio shares /projects/acme      # list share links under a path
folio share /projects/acme/docs --expires 7d --label "review"
folio unshare <share-id>
folio open /projects/acme/docs/design.md   # print or open the web URL
folio sync ./docs /projects/acme/docs --dry-run   # then without --dry-run
```

`sync` is one-way (local to Folio). `--delete` also trashes remote files missing locally. Run `--dry-run` first.

## Guest mode

With a share link and no account, use `--share <link>` on a read command:

```sh
folio --share https://folio.example.com/s/xxxx ls
folio --share https://folio.example.com/s/xxxx cat design.md
folio --share <edit-link> push notes.md      # needs an edit link
```

A view link reads only. Paths are relative to the shared item.

## Exit codes

| Code | Meaning                                           |
| ---- | ------------------------------------------------- |
| 0    | ok                                                |
| 1    | usage error (bad flags or arguments)              |
| 2    | not found                                         |
| 3    | auth: missing, expired or wrong-scope token       |
| 4    | conflict or validation (name taken, invalid file) |
| 5    | server or network error (retry later)             |

## Load more

Run `folio skills get folio --ref <name>` for:

- `references/markdown-mermaid.md`: what Markdown, KaTeX and Mermaid features render, and how to avoid Mermaid errors.
- `references/excalidraw.md`: a valid scene, text in shapes, arrows bound to shapes.
- `references/drawio.md`: the XML skeleton, styles, edges, multiple pages.
- `references/project-docs.md`: folder layout (for project docs), `sync`, naming, share scope and expiry.
- `templates/diagram.excalidraw`, `templates/diagram.drawio`, `templates/doc.md`: starting files.
