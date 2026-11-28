# Folders

Part of the [Folio proposals](README.md). Storage: [data-model.md](data-model.md). Sharing: [security.md](security.md).

Folders are the main way to organize things in Folio. A person uploads to `/projects/acme/`, and anyone with a link to that folder finds the file there.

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
| `pinned` | Pinned items come first in their folder and in the prompt's suggestions |
| `sort` | Default sort for the folder: `name`, `updated`, `kind` (and `asc`/`desc`) |

- **README.** If a folder contains `README.md`, the folder shows a README island that opens it as a note (`r`). This explains a folder with plain content and no extra API.

## Operations

| Operation | Behavior |
|---|---|
| Create | Creating a path creates missing parents: the client resolves the path in its tree and queues one optimistic folder create per missing segment, with client-generated IDs ([architecture.md](architecture.md#client-cache-and-optimistic-writes)) |
| Rename / move | Moves the whole subtree in one D1 update (only the folder row changes). A move into its own subtree is rejected with 409 (cycle check). A name clash returns 409 |
| Copy | Copies the subtree: new rows plus one R2 put per file (the R2 binding has no copy) |
| Trash | Trashing a folder trashes its subtree as one unit, and restoring it brings back the whole unit. If the original parent is gone, it is restored to the root. Items trashed on their own earlier stay in the trash |
| Share | A folder share link covers everything under it, including items added later ([security.md](security.md)) |
| Download | A zip built in the Worker as a stream, limited to 100 MB |

## Web UI

- **Folder view** (`/files/<path>`): the folder graph (see [canvas.md](canvas.md)). The folder is the focus node, its ancestors run left, sibling folders hang off the parent, children fan out right (pinned first, then folders, then files). Count bubbles peek into a subfolder; ⇧/⌘-click selects for move, trash and share.
- **Moving:** drag onto a folder node, or *Move to…* (a Command palette that searches folders).
- **Context menus:** every folder and file node has one (open, rename, move, pin, share, download, trash, folder
  settings), and so does the graph background (new, upload).
- **Empty folder:** shows the upload and new-file actions, and accepts dropped files.

## API additions

- `PATCH /api/folders/:id` accepts `name`, `parent_id`, `description`, `color`, `icon`, `pinned`, `sort`.
- `PATCH /api/files/:id` accepts `pinned`.
- `GET /api/tree` returns every folder (with its metadata) and file of the user's tree; listings are built on the client.
- `GET /api/folders/:id/zip` streams a zip of the subtree.

## Data model additions

- `folders`: `description`, `color`, `icon`, `pinned_at`, `sort`.
- `files`: `pinned_at`.
- Trashing a subtree sets `deleted_at` on the folder and records a `trash_batch_id` on every row it trashed, so a restore brings back exactly that set.
