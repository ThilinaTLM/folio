/**
 * Wire contract (docs/architecture/data.md). JSON, snake_case, ISO-8601 timestamps.
 * DB columns that may be empty are `nullable` (always present); optional request fields are `optional`.
 */
import { z } from 'zod';
import {
  ApiTokenIdSchema,
  FileIdSchema,
  FolderIdSchema,
  InviteIdSchema,
  ShareIdSchema,
  TrashBatchIdSchema,
  UserIdSchema,
} from './ids.ts';
import { FileKindSchema } from './kinds.ts';
import { LimitsSchema } from './limits.ts';
import { NameSchema } from './names.ts';

// ---- constants ------------------------------------------------------------------------------

/** Response header carrying the owner's new tree revision on every tree-changing request. */
export const TREE_REV_HEADER = 'Folio-Tree-Rev';
/** Custom header the SPA sends on state-changing requests (CSRF check). Any non-empty value, e.g. `web`. */
export const CSRF_HEADER = 'X-Folio-Client';
export const SHARE_TOKEN_PREFIX = 'fols_';
/** Personal API tokens (`Authorization: Bearer folt_…`), used by the CLI. */
export const API_TOKEN_PREFIX = 'folt_';
/** Share-link path on the app origin: `${APP_ORIGIN}/s/<token>`. */
export const SHARE_PATH_PREFIX = '/s/';
export const CSP_NONCE_PLACEHOLDER = '__FOLIO_CSP_NONCE__';
/**
 * The self-hosted draw.io webapp needs inline scripts and eval, so it gets a looser CSP than the app. It is
 * framed by the app (same origin) only and gets no nonce (security.md: it still shares the app origin).
 * Production sends it from `web/static/_headers` (static assets skip the Worker); `web/src/lib/app/static-headers.test.ts`
 * checks the two match, and the Worker's shell uses it as a fallback.
 */
export const DRAWIO_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-ancestors 'self'",
].join('; ');

// ---- primitives -----------------------------------------------------------------------------

export const TimestampSchema = z.iso.datetime({ offset: true });
export const Sha256Schema = z.string().regex(/^[0-9a-f]{64}$/, 'Expected a lowercase hex SHA-256');
export const FolderColorSchema = z.enum([
  'gray',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
]);
export type FolderColor = z.infer<typeof FolderColorSchema>;
export const SortKeySchema = z.enum(['name', 'updated', 'kind', 'size']);
export const SortDirSchema = z.enum(['asc', 'desc']);
export const FolderSortSchema = z.object({ key: SortKeySchema, dir: SortDirSchema });
export type FolderSort = z.infer<typeof FolderSortSchema>;
export const RoleSchema = z.enum(['admin', 'member']);
export type Role = z.infer<typeof RoleSchema>;
export const PermissionSchema = z.enum(['view', 'edit']);
export type Permission = z.infer<typeof PermissionSchema>;
export const ShareTargetTypeSchema = z.enum(['file', 'folder']);
export type ShareTargetType = z.infer<typeof ShareTargetTypeSchema>;
/**
 * A built-in folder the server creates and protects (no rename, move, trash or copy; contents and metadata are
 * editable). `quick_shares` is `/Quick Shares` under the root (docs/architecture/data.md).
 */
export const FolderBuiltinSchema = z.enum(['quick_shares']);
export type FolderBuiltin = z.infer<typeof FolderBuiltinSchema>;
export const QUICK_SHARES_FOLDER_NAME = 'Quick Shares';
export const QUICK_SHARES_FOLDER_ICON = '🔗';
/** Default lifetime of a quick-share link; the files stay. */
export const QUICK_SHARE_EXPIRY_DAYS = 30;
/** Folder `icon`: a single emoji (grapheme), at most 16 UTF-16 units. */
export const IconSchema = z.string().min(1).max(16);
/** Folder `description`: one line. */
export const DescriptionSchema = z
  .string()
  .max(500)
  .refine((s) => !/[\r\n]/.test(s), 'One line only');

// ---- auth -----------------------------------------------------------------------------------

export const UserDtoSchema = z.object({
  id: UserIdSchema,
  email: z.string(),
  name: z.string(),
  role: RoleSchema,
  root_folder_id: FolderIdSchema,
  created_at: TimestampSchema,
});
export type UserDto = z.infer<typeof UserDtoSchema>;

/** `read` tokens may only use `GET`/`HEAD` and never see edit-share links; `write` tokens act as the user. */
export const ApiTokenScopeSchema = z.enum(['read', 'write']);
export type ApiTokenScope = z.infer<typeof ApiTokenScopeSchema>;

/** The API token a request authenticated with (absent for cookie sessions). */
export const AuthTokenInfoSchema = z.object({
  id: ApiTokenIdSchema,
  name: z.string(),
  scope: ApiTokenScopeSchema,
  expires_at: TimestampSchema.nullable(),
});
export type AuthTokenInfo = z.infer<typeof AuthTokenInfoSchema>;

/** `GET /api/me`; also the response of login and accept-invite. `token` is set only for API-token requests. */
export const MeResponseSchema = z.object({
  user: UserDtoSchema,
  limits: LimitsSchema,
  token: AuthTokenInfoSchema.optional(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const LoginBodySchema = z.object({ email: z.string().min(1), password: z.string().min(1) });
export type LoginBody = z.infer<typeof LoginBodySchema>;
export const LoginResponseSchema = MeResponseSchema;
export type LoginResponse = MeResponse;
/** `POST /api/auth/logout`: no body; `204`. */
export const AcceptInviteBodySchema = z.object({
  token: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(256),
});
export type AcceptInviteBody = z.infer<typeof AcceptInviteBodySchema>;
export const AcceptInviteResponseSchema = MeResponseSchema;
export type AcceptInviteResponse = MeResponse;

// ---- folders / files ------------------------------------------------------------------------

export const FolderDtoSchema = z.object({
  id: FolderIdSchema,
  /** `null` only for the user's root folder. */
  parent_id: FolderIdSchema.nullable(),
  name: z.string(),
  description: z.string().nullable(),
  color: FolderColorSchema.nullable(),
  icon: z.string().nullable(),
  pinned_at: TimestampSchema.nullable(),
  sort: FolderSortSchema.nullable(),
  /** Set on built-in folders; absent from older servers and cached snapshots (treat as `null`). */
  builtin: FolderBuiltinSchema.nullable().optional(),
  created_at: TimestampSchema,
  updated_at: TimestampSchema,
});
export type FolderDto = z.infer<typeof FolderDtoSchema>;

export const FileDtoSchema = z.object({
  id: FileIdSchema,
  folder_id: FolderIdSchema,
  name: z.string(),
  kind: FileKindSchema,
  /** Lowercase hex SHA-256 of the stored content (the ETag of `/content`). */
  hash: Sha256Schema,
  size: z.number().int().nonnegative(),
  content_type: z.string(),
  description: z.string().nullable(),
  pinned_at: TimestampSchema.nullable(),
  created_at: TimestampSchema,
  updated_at: TimestampSchema,
  /** Who made the last change: a user, or an edit share (exactly one is set, or both null for none). */
  updated_by_user_id: UserIdSchema.nullable(),
  updated_by_share_id: ShareIdSchema.nullable(),
});
export type FileDto = z.infer<typeof FileDtoSchema>;

/** An item with a discriminator, for places that mix folders and files (trash, public target). */
export const FolderItemDtoSchema = FolderDtoSchema.extend({ type: z.literal('folder') });
export const FileItemDtoSchema = FileDtoSchema.extend({ type: z.literal('file') });
export const ItemDtoSchema = z.discriminatedUnion('type', [FolderItemDtoSchema, FileItemDtoSchema]);
export type FolderItemDto = z.infer<typeof FolderItemDtoSchema>;
export type FileItemDto = z.infer<typeof FileItemDtoSchema>;
export type ItemDto = z.infer<typeof ItemDtoSchema>;

/** Share as it appears in the tree: active shares only, never a token. */
export const ShareMarkerDtoSchema = z.object({
  id: ShareIdSchema,
  target_type: ShareTargetTypeSchema,
  target_id: z.union([FolderIdSchema, FileIdSchema]),
  permission: PermissionSchema,
  label: z.string().nullable(),
  expires_at: TimestampSchema.nullable(),
});
export type ShareMarkerDto = z.infer<typeof ShareMarkerDtoSchema>;

/** `GET /api/tree`. `rev` is also the `ETag` (`"<rev>"`); `If-None-Match` → `304`. */
export const TreeResponseSchema = z.object({
  rev: z.number().int().nonnegative(),
  folders: z.array(FolderDtoSchema),
  files: z.array(FileDtoSchema),
  shares: z.array(ShareMarkerDtoSchema),
});
export type TreeResponse = z.infer<typeof TreeResponseSchema>;

/**
 * `POST /api/folders/quick-shares`: no body. Returns the user's Quick Shares folder, creating it (or adopting a live
 * root child named `Quick Shares`) on first use: `201` when this call created or adopted it, else `200`.
 */
export const EnsureQuickSharesResponseSchema = FolderDtoSchema;
export type EnsureQuickSharesResponse = FolderDto;

/** `POST /api/folders`. Response: `FolderDto` (201). */
export const CreateFolderBodySchema = z.object({
  id: FolderIdSchema.optional(),
  parent_id: FolderIdSchema,
  name: NameSchema,
  description: DescriptionSchema.nullable().optional(),
  color: FolderColorSchema.nullable().optional(),
  icon: IconSchema.nullable().optional(),
});
export type CreateFolderBody = z.infer<typeof CreateFolderBodySchema>;

/** `PATCH /api/folders/:id`. Every field optional; `null` clears a metadata field. Response: `FolderDto`. */
export const PatchFolderBodySchema = z.object({
  name: NameSchema.optional(),
  parent_id: FolderIdSchema.optional(),
  description: DescriptionSchema.nullable().optional(),
  color: FolderColorSchema.nullable().optional(),
  icon: IconSchema.nullable().optional(),
  pinned: z.boolean().optional(),
  sort: FolderSortSchema.nullable().optional(),
});
export type PatchFolderBody = z.infer<typeof PatchFolderBodySchema>;

/** `POST /api/files?id=&folder_id=&name=&kind=` (raw body = content). Response: `FileDto` (201). */
export const CreateFileQuerySchema = z.object({
  id: FileIdSchema.optional(),
  folder_id: FolderIdSchema,
  name: NameSchema,
  /** Defaults to `kindOf(name)`; if given it must agree with the name's extension unless `file`. */
  kind: FileKindSchema.optional(),
});
export type CreateFileQuery = z.infer<typeof CreateFileQuerySchema>;

/** `PATCH /api/files/:id`. A rename must keep the kind (`kind_mismatch`). Response: `FileDto`. */
export const PatchFileBodySchema = z.object({
  name: NameSchema.optional(),
  folder_id: FolderIdSchema.optional(),
  description: DescriptionSchema.nullable().optional(),
  pinned: z.boolean().optional(),
});
export type PatchFileBody = z.infer<typeof PatchFileBodySchema>;

/** `POST /api/files/:id/copy`. Defaults: same folder, `uniqueName(..., name)`. Response: `FileDto` (201). */
export const CopyFileBodySchema = z.object({
  id: FileIdSchema.optional(),
  folder_id: FolderIdSchema.optional(),
  name: NameSchema.optional(),
});
export type CopyFileBody = z.infer<typeof CopyFileBodySchema>;

/** `DELETE /api/files/:id[?permanent=1]`. */
export const DeleteFileQuerySchema = z.object({ permanent: z.enum(['1', '0']).optional() });
export type DeleteFileQuery = z.infer<typeof DeleteFileQuerySchema>;

/** `PUT /api/files/:id/content` (also public edit) and bundle commit. `unchanged` = hash matched, nothing written. */
export const ContentSaveResponseSchema = z.object({ file: FileDtoSchema, unchanged: z.boolean() });
export type ContentSaveResponse = z.infer<typeof ContentSaveResponseSchema>;

// ---- HTML bundles ---------------------------------------------------------------------------

export const BundleEntrySchema = z.object({
  sha256: Sha256Schema,
  size: z.number().int().nonnegative(),
  content_type: z.string(),
});
export type BundleEntry = z.infer<typeof BundleEntrySchema>;
/** Manifest: relative path (no leading `/`) → entry. Must contain `index.html`. Stored as the file's content. */
export const BundleManifestSchema = z.record(z.string().min(1), BundleEntrySchema);
export type BundleManifest = z.infer<typeof BundleManifestSchema>;

/** `POST /api/files/:id/assets/missing`. */
export const AssetsMissingRequestSchema = z.object({ hashes: z.array(Sha256Schema).max(10000) });
export type AssetsMissingRequest = z.infer<typeof AssetsMissingRequestSchema>;
export const AssetsMissingResponseSchema = z.object({ missing: z.array(Sha256Schema) });
export type AssetsMissingResponse = z.infer<typeof AssetsMissingResponseSchema>;
/** `details` of a `missing_assets` error from a bundle commit. */
export const MissingAssetsDetailsSchema = z.object({ missing: z.array(Sha256Schema) });
export type MissingAssetsDetails = z.infer<typeof MissingAssetsDetailsSchema>;

// ---- trash ----------------------------------------------------------------------------------

export const TrashEntryDtoSchema = z.object({
  /** The item that was trashed on its own (the root of the batch). */
  item: ItemDtoSchema,
  /** Path the item had before it was trashed. */
  original_path: z.string(),
  batch_id: TrashBatchIdSchema,
  /** Number of rows in the batch (the item plus its subtree). */
  count: z.number().int().positive(),
  deleted_at: TimestampSchema,
});
export type TrashEntryDto = z.infer<typeof TrashEntryDtoSchema>;
/** `GET /api/trash`, newest first. */
export const TrashListResponseSchema = z.object({ entries: z.array(TrashEntryDtoSchema) });
export type TrashListResponse = z.infer<typeof TrashListResponseSchema>;

/** `POST /api/trash/:id/restore` (`:id` = the trashed item's id, or its batch id). */
export const RestoreResponseSchema = z.object({
  item: ItemDtoSchema,
  batch_id: TrashBatchIdSchema,
  /** Rows restored. */
  count: z.number().int().positive(),
  /** True when the original parent was gone/trashed and the item landed in the root. */
  restored_to_root: z.boolean(),
});
export type RestoreResponse = z.infer<typeof RestoreResponseSchema>;
/** `DELETE /api/trash` (empty the trash). */
export const EmptyTrashResponseSchema = z.object({ deleted: z.number().int().nonnegative() });
export type EmptyTrashResponse = z.infer<typeof EmptyTrashResponseSchema>;

// ---- shares ---------------------------------------------------------------------------------

export const ShareDtoSchema = ShareMarkerDtoSchema.extend({
  token_prefix: z.string(),
  revoked_at: TimestampSchema.nullable(),
  created_at: TimestampSchema,
  last_used_at: TimestampSchema.nullable().optional(),
  /**
   * The full link (`${APP_ORIGIN}/s/<token>`), for the owner only. `null` when it cannot be shown: shares made
   * before tokens were stored encrypted, a server without `SHARE_TOKEN_KEY`, or an edit link asked for by a `read`
   * API token. Never part of `GET /api/tree` markers or public responses.
   */
  url: z.string().nullable(),
});
export type ShareDto = z.infer<typeof ShareDtoSchema>;
/** `GET /api/shares[?target=<id>]`. */
export const ListSharesResponseSchema = z.object({ shares: z.array(ShareDtoSchema) });
export type ListSharesResponse = z.infer<typeof ListSharesResponseSchema>;
export const ListSharesQuerySchema = z.object({
  target: z.union([FolderIdSchema, FileIdSchema]).optional(),
});
export type ListSharesQuery = z.infer<typeof ListSharesQuerySchema>;

export const CreateShareBodySchema = z.object({
  target_id: z.union([FolderIdSchema, FileIdSchema]),
  permission: PermissionSchema.default('view'),
  label: z.string().trim().max(100).nullable().optional(),
  expires_at: TimestampSchema.nullable().optional(),
  /** Return an existing active share with the same target and permission instead of creating one. */
  reuse: z.boolean().optional(),
});
export type CreateShareBody = z.input<typeof CreateShareBodySchema>;
/**
 * `POST /api/shares`. `reused` is true when `reuse` returned an existing share. `token` (`fols_…`) is set when a
 * share was created, and on a reuse hit when the existing token can be shown (see `ShareDto.url`).
 */
export const CreateShareResponseSchema = z.object({
  share: ShareDtoSchema,
  token: z.string().startsWith(SHARE_TOKEN_PREFIX).nullable(),
  reused: z.boolean(),
});
export type CreateShareResponse = z.infer<typeof CreateShareResponseSchema>;
/** `PATCH /api/shares/:id`. Response: `ShareDto`. `DELETE /api/shares/:id` revokes (sets `revoked_at`), `204`. */
export const PatchShareBodySchema = z.object({
  permission: PermissionSchema.optional(),
  label: z.string().trim().max(100).nullable().optional(),
  expires_at: TimestampSchema.nullable().optional(),
});
export type PatchShareBody = z.infer<typeof PatchShareBodySchema>;

// ---- API tokens -----------------------------------------------------------------------------

/** Token management routes accept only a cookie session, never an API token. */
export const ApiTokenDtoSchema = z.object({
  id: ApiTokenIdSchema,
  name: z.string(),
  scope: ApiTokenScopeSchema,
  /** `folt_` plus the first 4 characters, to tell tokens apart. */
  token_prefix: z.string(),
  created_at: TimestampSchema,
  expires_at: TimestampSchema.nullable(),
  /** Updated at most once an hour. */
  last_used_at: TimestampSchema.nullable(),
});
export type ApiTokenDto = z.infer<typeof ApiTokenDtoSchema>;

/** `GET /api/tokens`: the caller's active (unrevoked) tokens, newest first, expired ones included. */
export const ListApiTokensResponseSchema = z.object({ tokens: z.array(ApiTokenDtoSchema) });
export type ListApiTokensResponse = z.infer<typeof ListApiTokensResponseSchema>;

export const CreateApiTokenBodySchema = z.object({
  name: z.string().trim().min(1).max(100),
  scope: ApiTokenScopeSchema,
  expires_at: TimestampSchema.nullable().optional(),
});
export type CreateApiTokenBody = z.infer<typeof CreateApiTokenBodySchema>;

/** `POST /api/tokens` (201). The token is shown only here; only its hash is stored. `DELETE /api/tokens/:id` revokes, `204`. */
export const CreateApiTokenResponseSchema = z.object({
  api_token: ApiTokenDtoSchema,
  token: z.string().startsWith(API_TOKEN_PREFIX),
});
export type CreateApiTokenResponse = z.infer<typeof CreateApiTokenResponseSchema>;

// ---- public (share token) -------------------------------------------------------------------

export const PublicShareInfoSchema = z.object({
  permission: PermissionSchema,
  target_type: ShareTargetTypeSchema,
  expires_at: TimestampSchema.nullable(),
  label: z.string().nullable(),
});
export type PublicShareInfo = z.infer<typeof PublicShareInfoSchema>;
/**
 * `GET /api/public/:token`. `target` is the shared file or folder. For folder shares `tree` holds everything
 * under the target (not including it); the target folder's `parent_id` is reported as null.
 * Expired/revoked/trashed → 404.
 */
export const PublicShareResponseSchema = z.object({
  share: PublicShareInfoSchema,
  target: ItemDtoSchema,
  tree: z.object({ folders: z.array(FolderDtoSchema), files: z.array(FileDtoSchema) }).optional(),
  /** Only with `?path=` on a folder share: the item at that path below the target (404 if there is none). */
  resolved: ItemDtoSchema.optional(),
});
export type PublicShareResponse = z.infer<typeof PublicShareResponseSchema>;
/** `POST /api/public/:token/files?id=&folder_id=&name=&kind=` uses `CreateFileQuery`; response `FileDto`. */

// ---- raw ------------------------------------------------------------------------------------

/** `POST /api/files/:id/raw-url`, `POST /api/public/:token/files/:id/raw-url`. */
export const RawUrlResponseSchema = z.object({ url: z.string(), expires_at: TimestampSchema });
export type RawUrlResponse = z.infer<typeof RawUrlResponseSchema>;

// ---- admin ----------------------------------------------------------------------------------

export const AdminUserDtoSchema = UserDtoSchema.extend({
  /** Total bytes of the user's non-trashed files. */
  used_bytes: z.number().int().nonnegative(),
  file_count: z.number().int().nonnegative(),
});
export type AdminUserDto = z.infer<typeof AdminUserDtoSchema>;

export const InviteDtoSchema = z.object({
  id: InviteIdSchema,
  email: z.string(),
  note: z.string().nullable(),
  created_by: UserIdSchema,
  expires_at: TimestampSchema,
  accepted_at: TimestampSchema.nullable(),
});
export type InviteDto = z.infer<typeof InviteDtoSchema>;

/** `GET /api/admin/users`. */
export const AdminUsersResponseSchema = z.object({
  users: z.array(AdminUserDtoSchema),
  invites: z.array(InviteDtoSchema),
});
export type AdminUsersResponse = z.infer<typeof AdminUsersResponseSchema>;

export const CreateInviteBodySchema = z.object({
  email: z.email(),
  note: z.string().trim().max(200).nullable().optional(),
  /** Defaults to 7. */
  expires_in_days: z.number().int().min(1).max(90).optional(),
});
export type CreateInviteBody = z.infer<typeof CreateInviteBodySchema>;
/** `POST /api/admin/invites`. The token is shown once; `accept_url` = `<origin>/invite/<token>` (web route). */
export const CreateInviteResponseSchema = z.object({
  invite: InviteDtoSchema,
  token: z.string(),
  accept_url: z.string(),
});
export type CreateInviteResponse = z.infer<typeof CreateInviteResponseSchema>;

// ---- additions (server phases 1-3, 5) -----------------------------------------------------------

/** Content type of the file content (the manifest) of an HTML bundle. `GET …/content` returns the manifest JSON. */
export const BUNDLE_CONTENT_TYPE = 'application/vnd.folio.bundle+json';

/** `POST /api/folders/:id/copy`. Defaults: same parent, `uniqueName(..., name)`. Copying into its own subtree is `409 cycle`. */
export const CopyFolderBodySchema = z.object({
  id: FolderIdSchema.optional(),
  parent_id: FolderIdSchema,
  name: NameSchema.optional(),
});
export type CopyFolderBody = z.infer<typeof CopyFolderBodySchema>;
/** Response (201): the new folder (first) plus every created descendant. Ids below the top item are server generated. */
export const CopyFolderResponseSchema = z.object({
  folders: z.array(FolderDtoSchema),
  files: z.array(FileDtoSchema),
});
export type CopyFolderResponse = z.infer<typeof CopyFolderResponseSchema>;

/** `PATCH /api/me`. Response: `MeResponse`. */
export const PatchMeBodySchema = z.object({ name: z.string().trim().min(1).max(100) });
export type PatchMeBody = z.infer<typeof PatchMeBodySchema>;
/** `POST /api/me/password` (204). Other sessions of the user stop working. */
export const ChangePasswordBodySchema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(8).max(256),
});
export type ChangePasswordBody = z.infer<typeof ChangePasswordBodySchema>;

/** `GET /api/auth/invite/:token` (unauthenticated, rate limited). Unknown/expired/accepted: `404 invite_invalid`. */
export const InviteInfoSchema = z.object({
  email: z.string(),
  note: z.string().nullable(),
  invited_by_name: z.string(),
  expires_at: TimestampSchema,
});
export type InviteInfo = z.infer<typeof InviteInfoSchema>;

/** `PATCH /api/admin/users/:id`. Response: `AdminUserDto`. Demoting the last admin is `409 last_admin`. */
export const PatchUserBodySchema = z.object({ role: RoleSchema });
export type PatchUserBody = z.infer<typeof PatchUserBodySchema>;

/** `DELETE /api/trash/:id` (the trashed item's id or its batch id): permanently delete that batch. `204`. */
