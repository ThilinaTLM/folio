# Folders

Part of the [Folio proposals](README.md). Storage: [data-model.md](data-model.md). Sharing: [security.md](security.md).

Folders are the main way to organize things in Folio. People and agents use the same tree: an agent publishes to `/projects/acme/`, and a person finds the file there in the web UI.

## Model

- Folders nest to any depth. Every user has one root folder (`/`).
- A folder holds files and folders. Names are unique within a folder, across both files and folders, among non-trashed items.
- A path such as `/projects/acme/q3.md` is the main address. IDs (`d_01J…` for folders, `f_01J…` for files) stay stable across renames and moves.
- Folder metadata, all optional:

| Field | Purpose |
|---|---|
| `description` | One line of Markdown, shown under the folder name |
| `color` | One of `gray`, `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `pink` ([design-system.md](design-system.md#folders)) |
| `icon` | A single emoji, shown on the folder icon |
| `pinned` | Pinned items appear first in their folder and in the sidebar's *Pinned* section |
| `sort` | Default sort for the folder: `name`, `updated`, `kind` (and `asc`/`desc`) |

- **README.** If a folder contains `README.md`, the folder page renders it below the listing, as on GitHub. This lets an agent explain a folder with plain content and no extra API.

## Operations

| Operation | Behavior |
|---|---|
| Create | `mkdir -p` creates missing parents. `push --create-parents` does the same for files |
| Rename / move | Moves the whole subtree in one D1 update (only the folder row changes). A move into its own subtree is rejected with 409 (cycle check). A name clash returns 409 / exit 4 |
| Copy | Copies the subtree. Blobs are referenced by version key, so file copies only need new rows plus one R2 put per file |
| Trash | Trashing a folder trashes its subtree as one unit, and restoring it brings back the whole unit. If the original parent is gone, it is restored to the root. Items trashed on their own earlier stay in the trash |
| Share | A folder share link covers everything under it, including items added later ([security.md](security.md)) |
| Download | `pull -r` in the CLI. In the web UI, a zip built in the Worker as a stream, limited to 100 MB for v1 |

## Web UI

- **Sidebar:** a *Pinned* section, then the folder tree (ui-sdk Tree: arrow keys, typeahead, drag and drop to move). It lazy-loads children, and the expanded state is saved locally.
- **Folder page** (`/f/<path>`): breadcrumbs, then a header with the folder icon, name, description, and the share and *New* actions. Pinned items come first, then folders, then files. A **grid / list** toggle is saved per user (ui-sdk Preferences, `data-view`). Multi-select (Shift/Ctrl) works for move, trash and share. The README is rendered below.
- **Moving:** drag onto a folder in the tree or listing, or *Move to…* (a Command palette that searches folders).
- **Empty folder:** shows `folio push` and upload hints, because agents and people both fill folders.

## CLI

```text
folio mkdir [-p] PATH [--color C] [--icon E] [--description D]
folio ls [PATH] [-r] [--kind K] [--long]       # folders first, pinned on top
folio tree [PATH] [--depth N]
folio mv SRC DST | cp [-r] SRC DST | rm [-r] PATH
folio folder set PATH [--color C] [--icon E] [--description D] [--sort S]
folio pin PATH | unpin PATH
```

`folio ls --json` returns entries with `type: "folder" | "file"` and the metadata fields above.

## API additions

- `PATCH /api/folders/:id` accepts `name`, `parent_id`, `description`, `color`, `icon`, `pinned`, `sort`.
- `PATCH /api/files/:id` accepts `pinned`.
- `GET /api/ls` returns folders and files in one list, with `type`.
- `GET /api/folders/:id/zip` streams a zip of the subtree.

## Data model additions

- `folders`: `description`, `color`, `icon`, `pinned_at`, `sort`.
- `files`: `pinned_at`.
- Trashing a subtree sets `deleted_at` on the folder and records a `trash_batch_id` on every row it trashed, so a restore brings back exactly that set.

## Not in v1

- Tags or labels across folders. Folders, pins and search cover v1. Tags are an [open question](open-questions.md).
- Smart folders (saved searches).
- Per-folder permissions for other members. There are still no user-to-user ACLs. Sharing is by link.
