# Data and storage

D1 holds metadata, R2 holds bytes. Schema: `server/src/db/schema.ts` (Drizzle); migrations: `server/migrations/`; write
paths: `server/src/services/files.ts`, `server/src/lib/tree.ts`; contract: `shared/src/`.

## Rules

- **MUST: migrations are additive.** CI runs build → migrate → deploy, so the old Worker serves traffic against the new
  schema for a while. _Why:_ a dropped or renamed column breaks the live Worker mid-deploy.
- **MUST: every write that changes what `GET /api/tree` returns bumps the owner's `users.tree_rev` in the same D1
  batch** (`commit`/`bumpRev` in `server/src/lib/tree.ts`, rev bump last). This covers create, rename, move, copy,
  metadata, pin, content hash or size, trash, restore, purge, and share create or revoke. Guest writes through an edit
  share bump the **owner's** rev, and the purge cron bumps it once per affected user. _Why:_ the rev is the tree's
  `ETag`, and the client only merges a reply when the rev is exactly one more than the last one it knows
  ([client-cache.md](client-cache.md)). A missed bump leaves clients showing stale trees until something else
  changes.
- **MUST: blobs are content-addressed and never overwritten.** Content goes to `files/{id}/c/{sha256}` and bundle
  assets to `files/{id}/assets/{sha256}` (`server/src/services/blobs.ts`). A save writes in this order: skip if the
  hash is unchanged; put the new blob; update D1; delete the old blob best effort. _Why:_ a reader may be streaming
  the old blob, and a failed step leaves an orphan instead of a broken file.
- **MUST: names are unique, case-sensitively, within a folder among non-trashed items, across files and folders.**
  This is enforced by partial unique indexes (`WHERE deleted_at IS NULL`) plus a check in the write path for
  files-vs-folders clashes. _Why:_ items are addressed by path, so two items with one path would be ambiguous.
- **MUST: every user has a root folder row.** All other folders have a non-null `parent_id`. _Why:_ SQLite treats
  NULLs as distinct in unique indexes, so items with a NULL parent would escape the name check.
- **MUST: built-in folders cannot be renamed, moved, trashed or copied** (`409 builtin_folder`,
  `assertNotBuiltin` in `server/src/services/files.ts`, mirrored by the client). Their contents, and their colour,
  icon, description, pin and sort, change like any folder's. A partial unique index (`folders_builtin`: owner and
  `builtin`, live rows) allows at most one of each per user. _Why:_ clients find them by marker, not by name, and the
  CLI relies on Quick Shares existing where the server put it.
- **Folder moves run a cycle check**: walk up from the new parent and reject with 409 if the moved folder is an
  ancestor.
- **Last write wins.** There are no versions, no `If-Match` and no history; a file has one current content. Two people
  saving one file at once is rare here, and losing one edit is the accepted cost of a simpler API and UI.
- **The kind is fixed at creation** and comes from the extension (`shared/src/kinds.ts`). A rename must keep the kind
  (`kind_mismatch`), except for the `file` kind.
- No D1 foreign keys. Deletes are explicit and batched, and the cron cleans up orphans.
- Timestamps are ISO-8601 strings. IDs are prefixed ULIDs (`d_` folders, `f_` files, `t_` trash batches, `k_` API tokens…,
  `shared/src/ids.ts`). Clients may generate IDs for creates; the server validates the format and answers
  `409 id_conflict` on reuse.

## Design

| Table     | Holds                                                                                                                       |
| --------- | --------------------------------------------------------------------------------------------------------------------------- |
| `users`   | account, role (`admin`/`member`), `root_folder_id`, `tree_rev`                                                              |
| `invites` | token hash, expiry, acceptance                                                                                              |
| `folders` | tree structure plus metadata (description, color, icon, pin, sort), `builtin` marker, `trash_batch_id`, `deleted_at`       |
| `files`   | name, kind, content `hash` and `size`, metadata, `updated_by_user_id` or `updated_by_share_id`, `trash_batch_id`, `deleted_at` |
| `shares`  | token hash and prefix, `token_enc` (the token, encrypted; [security.md](security.md)), target, permission (`view`/`edit`), expiry, revocation |
| `api_tokens` | personal API tokens for the CLI: user, name, scope (`read`/`write`), token hash and prefix, expiry, `last_used_at`, revocation. Not part of the tree, so no `tree_rev` bump |

- **Paths** are resolved on the client from the tree. The server resolves paths only for share views, by walking
  `parent_id` from the share's target folder. Listings, lookups and search (names and descriptions only) never touch
  R2.
- **Quick Shares** is the only built-in folder (`builtin = 'quick_shares'`): `/Quick Shares` under the root, for
  one-shot sharing from the CLI ([cli.md](cli.md)). It is created lazily by `POST /api/folders/quick-shares`, pinned
  with the icon 🔗, in one batch with the rev bump; later calls return it with no bump. A live root folder already
  named `Quick Shares` is adopted (marked, and pinned and given the icon only if it had none); if a file holds the
  name, the folder gets the next free name. Concurrent first calls are safe: the unique index fails the loser's whole
  batch, and it returns the winner's folder. There is no backfill; users who never quick-share have no such folder.
- **Trash** is a soft delete (`deleted_at`). Trashing a folder marks its whole subtree with one `trash_batch_id`;
  restoring that batch brings back exactly that set, at the root if the original parent is gone. Items trashed on
  their own earlier stay in the trash.
- **Purge cron** (`0 4 * * *`, `server/src/services/purge.ts`): deletes items trashed more than 30 days ago, with their
  shares, and removes R2 blobs that no row references, after a 1 h grace period.
- **HTML bundles** store a manifest (`path → {sha256, size, content_type}`) as the file's content, and each asset under
  `files/{id}/assets/`. The browser uploads only missing assets and then commits; the commit fails with the list of
  missing hashes. Server-side unzip (`server/src/services/bundle.ts`) exists only for small uploads, because the Worker
  has 128 MB of memory.
- **Copy** writes new rows plus one R2 put per file (the R2 binding has no copy), capped at 400 files per folder copy
  because each file costs two subrequests.

> **Known debt:** some write paths check, then act, in separate D1 batches: creating or copying into a folder that is
> being trashed at the same moment can leave a live file inside a trashed folder, and the last-admin guard
> can be raced into leaving no admin. Do not extend this pattern. Fix: [proposal](../proposals/write-path-races.md).

## Gotchas

- A restore whose name is taken gets a unique name (`uniqueName`). The rename happens while the item is still
  trashed, because the partial unique index ignores trashed rows (`server/src/routes/trash.ts`).
- `trashFolder` trashes files before the folder: the subtree walk relies on `deleted_at IS NULL` on the folder.
- `copyFolder` spreads source rows, so it must reset `builtin` to NULL; only the server's ensure path sets it.
- Changing the schema: edit `schema.ts`, run `pnpm db:generate`, and commit the generated SQL and `meta/`.
- A full tree is about 250 bytes per item before gzip. If trees grow far past 10k items, add a `?since=<rev>` delta
  with tombstones; the client model does not change.

## Change risk

| Area                                        | Risk   | Why                                  | Required care                                                                    |
| ------------------------------------------- | ------ | ------------------------------------ | -------------------------------------------------------------------------------- |
| D1 schema, migrations                       | High   | user data, live Worker during deploy | additive migration, test against `server/test`, user sign-off for anything lossy |
| R2 key layout, manifest format              | High   | existing blobs and bundles           | migration plan; old keys keep working                                            |
| `tree_rev` bumps, unique indexes, trash batches | High   | silent staleness or lost items       | server tests for the new write path; check the bump is in the same batch         |
| Purge and orphan sweep                      | High   | irreversible deletes                 | `server/test/cron.test.ts`; keep the grace period                                |
| Size limits (`wrangler.jsonc` vars)         | Medium | config change plus deploy            | keep `shared/src/limits.ts` defaults in sync                                     |
