/**
 * Mock data types, close to docs/proposals/data-model.md and folders.md.
 * Field names are camelCase versions of the D1 columns. Timestamps are ISO strings.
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

/** A person or an agent identity (an API-token holder such as `claude-agent`). */
export interface User {
  id: Id;
  email: string;
  name: string;
  /** `agent` identities show a bot badge and never log in. */
  kind: 'person' | 'agent';
  role: 'admin' | 'member';
  rootFolderId: Id;
  /** Last request seen from this user or agent. */
  lastActiveAt?: Iso;
  createdAt: Iso;
}

export interface Invite {
  id: Id;
  email: string;
  note?: string;
  createdBy: Id;
  expiresAt: Iso;
  acceptedAt?: Iso;
}

export interface ApiToken {
  id: Id;
  userId: Id;
  name: string;
  /** Shown in lists, e.g. `fol_3kQ9`. */
  prefix: string;
  lastUsedAt?: Iso;
  expiresAt?: Iso;
  createdAt: Iso;
}

interface ItemBase {
  id: Id;
  ownerId: Id;
  name: string;
  description?: string;
  /** Set = pinned (sorted first in its folder and shown in the sidebar). */
  pinnedAt?: Iso;
  createdAt: Iso;
  updatedAt: Iso;
  /** Who made the last change. */
  updatedBy: Id;
  deletedAt?: Iso;
  /** Items trashed together share a batch; restoring brings back exactly that set. */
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
}

export interface FileItem extends ItemBase {
  type: 'file';
  folderId: Id;
  kind: FileKind;
  version: number;
  size: number;
  contentType: string;
  /** Forms: accepting responses or not. */
  state?: 'open' | 'closed';
}

export type Item = Folder | FileItem;

export interface Revision {
  fileId: Id;
  version: number;
  size: number;
  authorId: Id;
  message?: string;
  createdAt: Iso;
}

export type SharePermission = 'view' | 'comment' | 'edit';

export interface Share {
  id: Id;
  /** First characters of the link token (the full token is only shown once, on creation). */
  tokenPrefix: string;
  targetType: 'file' | 'folder';
  targetId: Id;
  permission: SharePermission;
  label?: string;
  expiresAt?: Iso;
  createdBy: Id;
  createdAt: Iso;
  revokedAt?: Iso;
  // --- share agent ---
  /** Mock only: the full token, so public `/s/<token>` URLs work. The real API stores a hash. */
  token?: string;
  lastUsedAt?: Iso;
}

export type CommentAnchor =
  | { type: 'lines'; start: number; end: number; quote?: string }
  | { type: 'cells'; range: string }
  | { type: 'element'; id: string };

export interface Comment {
  id: Id;
  fileId: Id;
  /** Set on replies. */
  parentId?: Id;
  /** A user id, or a guest display name via a share. */
  authorId?: Id;
  authorName: string;
  body: string;
  anchor?: CommentAnchor;
  /** The file version the anchor refers to. */
  fileVersion: number;
  resolvedAt?: Iso;
  createdAt: Iso;
}

export interface FormResponse {
  id: Id;
  fileId: Id;
  formVersion: number;
  answers: Record<string, string | string[] | number | boolean>;
  shareId?: Id;
  submittedAt: Iso;
}

/** What `list()` returns for one folder, already grouped for display. */
export interface Listing {
  pinned: Item[];
  folders: Folder[];
  files: FileItem[];
}

export type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

export interface TrashEntry {
  item: Item;
  /** Path the item had before it was trashed. */
  originalPath: string;
  /** Number of items in its batch (including itself). */
  count: number;
}
