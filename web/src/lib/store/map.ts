/** The one place where wire DTOs (snake_case) become client types (camelCase). */
import type {
  AdminUserDto,
  FileDto,
  FolderDto,
  InviteDto,
  ItemDto,
  Limits as LimitsDto,
  ApiTokenDto,
  ShareDto,
  ShareMarkerDto,
  TrashEntryDto,
  UserDto,
} from '@folio/shared';
import type {
  AdminUser,
  FileItem,
  Folder,
  Invite,
  Item,
  Limits,
  ApiToken,
  Share,
  ShareMarker,
  TrashEntry,
  User,
} from './types.ts';

const opt = <T>(v: T | null | undefined): T | undefined => v ?? undefined;

export function folderFromDto(d: FolderDto): Folder {
  return {
    id: d.id,
    type: 'folder',
    parentId: d.parent_id,
    name: d.name,
    description: opt(d.description),
    color: opt(d.color),
    icon: opt(d.icon),
    pinnedAt: opt(d.pinned_at),
    sort: opt(d.sort),
    builtin: d.builtin ?? null,
    createdAt: d.created_at,
    updatedAt: d.updated_at,
    updatedBy: '',
  };
}

export function fileFromDto(d: FileDto): FileItem {
  return {
    id: d.id,
    type: 'file',
    folderId: d.folder_id,
    name: d.name,
    kind: d.kind,
    hash: d.hash,
    size: d.size,
    contentType: d.content_type,
    description: opt(d.description),
    pinnedAt: opt(d.pinned_at),
    createdAt: d.created_at,
    updatedAt: d.updated_at,
    updatedBy: d.updated_by_user_id ?? d.updated_by_share_id ?? '',
  };
}

export function itemFromDto(d: ItemDto): Item {
  return d.type === 'folder' ? folderFromDto(d) : fileFromDto(d);
}

export function markerFromDto(d: ShareMarkerDto): ShareMarker {
  return {
    id: d.id,
    targetType: d.target_type,
    targetId: d.target_id,
    permission: d.permission,
    label: opt(d.label),
    expiresAt: opt(d.expires_at),
  };
}

export function shareFromDto(d: ShareDto): Share {
  return {
    ...markerFromDto(d),
    tokenPrefix: d.token_prefix,
    createdAt: d.created_at,
    revokedAt: opt(d.revoked_at),
    lastUsedAt: opt(d.last_used_at),
    url: opt(d.url),
  };
}

export function apiTokenFromDto(d: ApiTokenDto): ApiToken {
  return {
    id: d.id,
    name: d.name,
    scope: d.scope,
    tokenPrefix: d.token_prefix,
    createdAt: d.created_at,
    expiresAt: opt(d.expires_at),
    lastUsedAt: opt(d.last_used_at),
  };
}

export function userFromDto(d: UserDto): User {
  return {
    id: d.id,
    email: d.email,
    name: d.name,
    role: d.role,
    rootFolderId: d.root_folder_id,
    createdAt: d.created_at,
  };
}

export function adminUserFromDto(d: AdminUserDto): AdminUser {
  return { ...userFromDto(d), usedBytes: d.used_bytes, fileCount: d.file_count };
}

export function inviteFromDto(d: InviteDto): Invite {
  return {
    id: d.id,
    email: d.email,
    note: opt(d.note),
    createdBy: d.created_by,
    expiresAt: d.expires_at,
    acceptedAt: opt(d.accepted_at),
  };
}

export function limitsFromDto(d: LimitsDto): Limits {
  return {
    maxFileBytes: d.max_file_bytes,
    maxBundleBytes: d.max_bundle_bytes,
    maxZipUploadBytes: d.max_zip_upload_bytes,
  };
}

export function trashEntryFromDto(d: TrashEntryDto): TrashEntry {
  const item = itemFromDto(d.item);
  item.deletedAt = d.deleted_at;
  item.trashBatchId = d.batch_id;
  return { item, originalPath: d.original_path, count: d.count, batchId: d.batch_id };
}
