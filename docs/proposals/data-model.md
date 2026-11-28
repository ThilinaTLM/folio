# Data model (D1)

Part of the [Folio proposals](README.md).

```mermaid
erDiagram
  users ||--o{ api_tokens : has
  users ||--o{ folders : owns
  users ||--o{ files : owns
  folders ||--o{ folders : contains
  folders ||--o{ files : contains
  files ||--o{ form_responses : collects
  shares }o--|| files : "targets (file)"
  shares }o--|| folders : "targets (folder)"
```

| Table | Key columns |
|---|---|
| `users` | id, email (unique), name, password_hash (PBKDF2), role (`admin`/`member`), root_folder_id, created_at |
| `invites` | id, email, token_hash, note, created_by, expires_at, accepted_at |
| `api_tokens` | id, user_id, name, token_hash, prefix (shown in lists), last_used_at, expires_at, created_at |
| `folders` | id, owner_id, parent_id (NOT NULL except the per-user root row), name, description, color, icon, pinned_at, sort, trash_batch_id, created_at, updated_at, deleted_at ([folders.md](folders.md)) |
| `files` | id, owner_id, folder_id, name, kind, hash (SHA-256 of the content), size, content_type, description, state (form `open`/`closed`), pinned_at, trash_batch_id, created_at, updated_at, updated_by_user_id \| updated_by_share_id, deleted_at |
| `shares` | id, token_hash, token_prefix, target_type, target_id, permission (`view`/`edit`), label, expires_at, created_by, created_at, revoked_at |
| `form_responses` | id, file_id, answers (JSON), share_id, submitted_at, meta (JSON: user-agent hash, etc.) |

## Names, roots and uniqueness

- Names are **unique (case-sensitive) within a folder** among non-trashed items. Agents address files by **path** (`/reports/q3.md`) or by **ID** (`f_01J…`, ULID-based with a prefix).
- **Root items.** A root item with `parent_id NULL` would break uniqueness, because SQLite treats NULLs as distinct in unique indexes. So each user gets a **root folder row**, and every other folder has `parent_id NOT NULL`. (Alternative: an expression index on `COALESCE(parent_id, '')`.)
- **The unique index must be partial**, so trashed items do not block a name:
  `CREATE UNIQUE INDEX folders_name ON folders(parent_id, name) WHERE deleted_at IS NULL;`
  and the same for `files(folder_id, name)`. Files and folders in one folder also must not share a name, which the write path checks.
- **Folder moves need a cycle check.** Before a move, walk up from the new parent and reject if the moved folder is an ancestor (409).
- **Path resolution** (`GET /api/resolve?path=`) uses a recursive CTE that walks the path segments from the user's root folder. Listings and lookups never touch R2.
- **Search v1** covers names and descriptions only.

## Trash

Trash is a soft delete (`deleted_at`), purged after 30 days by a cron job. For a shared folder with edit permission, a guest delete moves the item to the **owner's** trash ([security.md](security.md)).
