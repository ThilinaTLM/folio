# Data model (D1)

Part of the [Folio proposals](README.md).

```mermaid
erDiagram
  users ||--o{ folders : owns
  users ||--o{ files : owns
  folders ||--o{ folders : contains
  folders ||--o{ files : contains
  shares }o--|| files : "targets (file)"
  shares }o--|| folders : "targets (folder)"
```

| Table | Key columns |
|---|---|
| `users` | id, email (unique), name, password_hash (PBKDF2), role (`admin`/`member`), root_folder_id, tree_rev, created_at |
| `invites` | id, email, token_hash, note, created_by, expires_at, accepted_at |
| `folders` | id, owner_id, parent_id (NOT NULL except the per-user root row), name, description, color, icon, pinned_at, sort, trash_batch_id, created_at, updated_at, deleted_at ([folders.md](folders.md)) |
| `files` | id, owner_id, folder_id, name, kind, hash (SHA-256 of the content), size, content_type, description, pinned_at, trash_batch_id, created_at, updated_at, updated_by_user_id \| updated_by_share_id, deleted_at |
| `shares` | id, token_hash, token_prefix, target_type, target_id, permission (`view`/`edit`), label, expires_at, created_by, created_at, revoked_at |

## Names, roots and uniqueness

- Names are **unique (case-sensitive) within a folder** among non-trashed items. Files and folders are addressed by **path** (`/reports/q3.md`) or by **ID** (`f_01J…`, ULID-based with a prefix).
- **Root items.** A root item with `parent_id NULL` would break uniqueness, because SQLite treats NULLs as distinct in unique indexes. So each user gets a **root folder row**, and every other folder has `parent_id NOT NULL`.
- **The unique index must be partial**, so trashed items do not block a name:
  `CREATE UNIQUE INDEX folders_name ON folders(parent_id, name) WHERE deleted_at IS NULL;`
  and the same for `files(folder_id, name)`. Files and folders in one folder also must not share a name, which the write path checks.
- **Folder moves need a cycle check.** Before a move, walk up from the new parent and reject if the moved folder is an ancestor (409).
- **Path resolution** happens on the client from `GET /api/tree`. The server resolves paths only for share views (`/s/<token>/<path>`), with a recursive CTE that walks the segments from the share's target folder. Listings and lookups never touch R2.
- **Search** covers names and descriptions only, and runs on the client from the tree.

## Tree revision

`users.tree_rev` (`INTEGER NOT NULL DEFAULT 0`) is the `ETag` of `GET /api/tree` ([architecture.md](architecture.md#client-cache-and-optimistic-writes)). Every write that changes what the tree returns (create, rename, move, copy, metadata, pin, content hash or size, trash, restore, purge, share create or revoke) runs `UPDATE users SET tree_rev = tree_rev + 1 WHERE id = ? RETURNING tree_rev` in the **same D1 batch** as the change, so the revision and the data never disagree. Guest writes through an edit share bump the **owner's** revision. The 30-day trash purge cron bumps it once per affected user.

## Trash

Trash is a soft delete (`deleted_at`), purged after 30 days by a cron job. For a shared folder with edit permission, a guest delete moves the item to the **owner's** trash ([security.md](security.md)).
