/**
 * D1 schema (docs/architecture/data.md). Timestamps are ISO-8601 strings.
 * No foreign keys are declared: deletes are explicit and batched, and the orphan cron cleans up blobs.
 */
import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['admin', 'member'] }).notNull(),
  rootFolderId: text('root_folder_id').notNull(),
  /** ETag of GET /api/tree; bumped in the same batch as every tree-changing write. */
  treeRev: integer('tree_rev').notNull().default(0),
  createdAt: text('created_at').notNull(),
});

export const invites = sqliteTable('invites', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  note: text('note'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  expiresAt: text('expires_at').notNull(),
  acceptedAt: text('accepted_at'),
});

export const folders = sqliteTable(
  'folders',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').notNull(),
    /** NULL only for the per-user root row (so the unique name index works everywhere else). */
    parentId: text('parent_id'),
    name: text('name').notNull(),
    description: text('description'),
    color: text('color'),
    icon: text('icon'),
    pinnedAt: text('pinned_at'),
    /** JSON `{key, dir}` */
    sort: text('sort'),
    /** Built-in folder marker (`quick_shares`); NULL for ordinary folders. At most one live per owner and value. */
    builtin: text('builtin', { enum: ['quick_shares'] }),
    trashBatchId: text('trash_batch_id'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    deletedAt: text('deleted_at'),
  },
  (t) => [
    uniqueIndex('folders_name')
      .on(t.parentId, t.name)
      .where(sql`deleted_at IS NULL`),
    uniqueIndex('folders_builtin')
      .on(t.ownerId, t.builtin)
      .where(sql`builtin IS NOT NULL AND deleted_at IS NULL`),
    index('folders_owner').on(t.ownerId),
    index('folders_parent').on(t.parentId),
    index('folders_batch').on(t.trashBatchId),
  ],
);

export const files = sqliteTable(
  'files',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id').notNull(),
    folderId: text('folder_id').notNull(),
    name: text('name').notNull(),
    kind: text('kind', {
      enum: ['markdown', 'excalidraw', 'drawio', 'sheet', 'html', 'file'],
    }).notNull(),
    hash: text('hash').notNull(),
    size: integer('size').notNull(),
    contentType: text('content_type').notNull(),
    description: text('description'),
    pinnedAt: text('pinned_at'),
    trashBatchId: text('trash_batch_id'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
    updatedByUserId: text('updated_by_user_id'),
    updatedByShareId: text('updated_by_share_id'),
    deletedAt: text('deleted_at'),
  },
  (t) => [
    uniqueIndex('files_name')
      .on(t.folderId, t.name)
      .where(sql`deleted_at IS NULL`),
    index('files_owner').on(t.ownerId),
    index('files_folder').on(t.folderId),
    index('files_batch').on(t.trashBatchId),
  ],
);

export const shares = sqliteTable(
  'shares',
  {
    id: text('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    tokenPrefix: text('token_prefix').notNull(),
    /** The token, AES-GCM encrypted with `SHARE_TOKEN_KEY` (`v1.<iv>.<ct>`), so the owner can copy the link again. */
    tokenEnc: text('token_enc'),
    targetType: text('target_type', { enum: ['file', 'folder'] }).notNull(),
    targetId: text('target_id').notNull(),
    ownerId: text('owner_id').notNull(),
    permission: text('permission', { enum: ['view', 'edit'] }).notNull(),
    label: text('label'),
    expiresAt: text('expires_at'),
    createdBy: text('created_by').notNull(),
    createdAt: text('created_at').notNull(),
    revokedAt: text('revoked_at'),
  },
  (t) => [index('shares_target').on(t.targetId), index('shares_owner').on(t.ownerId)],
);

/** Personal API tokens (`folt_…`) for the CLI. Only the hash is stored. */
export const apiTokens = sqliteTable(
  'api_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    name: text('name').notNull(),
    scope: text('scope', { enum: ['read', 'write'] }).notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    tokenPrefix: text('token_prefix').notNull(),
    createdAt: text('created_at').notNull(),
    expiresAt: text('expires_at'),
    lastUsedAt: text('last_used_at'),
    revokedAt: text('revoked_at'),
  },
  (t) => [index('api_tokens_user').on(t.userId)],
);

export type UserRow = typeof users.$inferSelect;
export type InviteRow = typeof invites.$inferSelect;
export type FolderRow = typeof folders.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type ShareRow = typeof shares.$inferSelect;
export type ApiTokenRow = typeof apiTokens.$inferSelect;
