/**
 * Client-side model types (camelCase). The wire format is snake_case (`@folio/shared`);
 * `map.ts` is the only place that converts between the two.
 */
import type { FileKind } from '#lib/kinds.ts';
import type { FolderColor } from '#lib/folderColors.ts';

export type { FileKind, FolderColor };

export type Id = string;
export type Iso = string;

export type SortKey = 'name' | 'updated' | 'kind' | 'size';
export type SortDir = 'asc' | 'desc';
export interface FolderSort {
  key: SortKey;
  dir: SortDir;
}

export interface User {
  id: Id;
  email: string;
  name: string;
  role: 'admin' | 'member';
  rootFolderId: Id;
  createdAt: Iso;
}

/** A user as listed in Admin (adds usage). */
export interface AdminUser extends User {
  usedBytes: number;
  fileCount: number;
}

export interface Invite {
  id: Id;
  email: string;
  note?: string;
  createdBy: Id;
  expiresAt: Iso;
  acceptedAt?: Iso;
}

interface ItemBase {
  id: Id;
  name: string;
  description?: string;
  /** Set = pinned (sorted first in its folder and shown in the places list). */
  pinnedAt?: Iso;
  createdAt: Iso;
  updatedAt: Iso;
  /** Who made the last change: a user id, or the id of an edit share. Empty when unknown. */
  updatedBy: Id;
  /** Set only on items listed in the trash. */
  deletedAt?: Iso;
  trashBatchId?: Id;
}

export interface Folder extends ItemBase {
  type: 'folder';
  /** `null` only for the per-user root folder. */
  parentId: Id | null;
  color?: FolderColor;
  /** A single emoji. */
  icon?: string;
  sort?: FolderSort;
  /** A built-in folder the server protects (not renamed, moved, copied or trashed). Absent in old snapshots = none. */
  builtin?: 'quick_shares' | null;
}

export interface FileItem extends ItemBase {
  type: 'file';
  folderId: Id;
  kind: FileKind;
  size: number;
  /** Lowercase hex SHA-256 of the content; empty while the file is only pending (not yet created on the server). */
  hash: string;
  contentType: string;
}

export type Item = Folder | FileItem;

export type SharePermission = 'view' | 'edit';

/** An active share as it appears in the tree (no token, no hash). */
export interface ShareMarker {
  id: Id;
  targetType: 'file' | 'folder';
  targetId: Id;
  permission: SharePermission;
  label?: string;
  expiresAt?: Iso;
}

export interface Share extends ShareMarker {
  /** First characters of the link token (the full token is only shown once, on creation). */
  tokenPrefix: string;
  createdAt: Iso;
  revokedAt?: Iso;
  lastUsedAt?: Iso;
  /** The full link, for the owner. Absent when it can't be shown (older links). */
  url?: string;
}

export type ApiTokenScope = 'read' | 'write';

/** An API token for the `folio` CLI. The secret is shown once, on creation. */
export interface ApiToken {
  id: Id;
  name: string;
  scope: ApiTokenScope;
  /** `folt_` plus the first characters. */
  tokenPrefix: string;
  createdAt: Iso;
  expiresAt?: Iso;
  lastUsedAt?: Iso;
}

/** What `list()` returns for one folder, already grouped for display. */
export interface Listing {
  pinned: Item[];
  folders: Folder[];
  files: FileItem[];
}

export type Result<T = undefined> =
  | {
      ok: true;
      value: T;
      /** Settles when the server answered: true confirmed, false failed. */ done?: Promise<boolean>;
    }
  | { ok: false; error: string; code?: string };

export interface TrashEntry {
  item: Item;
  /** Path the item had before it was trashed. */
  originalPath: string;
  /** Number of items in its batch (including itself). */
  count: number;
  batchId?: Id;
}

export interface Limits {
  maxFileBytes: number;
  maxBundleBytes: number;
  maxZipUploadBytes: number;
}
