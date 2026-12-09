import type {
  FileDto,
  FolderDto,
  FolderSort,
  ItemDto,
  ShareDto,
  ShareMarkerDto,
} from '@folio/shared';
import type { FileRow, FolderRow, ShareRow } from '../db/schema.ts';

function parseSort(s: string | null): FolderSort | null {
  if (!s) return null;
  try {
    return JSON.parse(s) as FolderSort;
  } catch {
    return null;
  }
}

export function folderDto(r: FolderRow, opts?: { asRoot?: boolean }): FolderDto {
  return {
    id: r.id as FolderDto['id'],
    parent_id: opts?.asRoot ? null : (r.parentId as FolderDto['parent_id']),
    name: r.name,
    description: r.description,
    color: r.color as FolderDto['color'],
    icon: r.icon,
    pinned_at: r.pinnedAt,
    sort: parseSort(r.sort),
    builtin: r.builtin ?? null,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}

export function fileDto(r: FileRow): FileDto {
  return {
    id: r.id as FileDto['id'],
    folder_id: r.folderId as FileDto['folder_id'],
    name: r.name,
    kind: r.kind,
    hash: r.hash,
    size: r.size,
    content_type: r.contentType,
    description: r.description,
    pinned_at: r.pinnedAt,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
    updated_by_user_id: r.updatedByUserId as FileDto['updated_by_user_id'],
    updated_by_share_id: r.updatedByShareId as FileDto['updated_by_share_id'],
  };
}

export const folderItem = (r: FolderRow, opts?: { asRoot?: boolean }): ItemDto => ({
  type: 'folder',
  ...folderDto(r, opts),
});
export const fileItem = (r: FileRow): ItemDto => ({ type: 'file', ...fileDto(r) });

export function shareMarker(r: ShareRow): ShareMarkerDto {
  return {
    id: r.id as ShareMarkerDto['id'],
    target_type: r.targetType,
    target_id: r.targetId as ShareMarkerDto['target_id'],
    permission: r.permission,
    label: r.label,
    expires_at: r.expiresAt,
  };
}

/** `url` is the full link when the caller may see it (routes/shares.ts `revealToken`), else null. */
export function shareDto(r: ShareRow, url: string | null): ShareDto {
  return {
    ...shareMarker(r),
    token_prefix: r.tokenPrefix,
    revoked_at: r.revokedAt,
    created_at: r.createdAt,
    url,
  };
}

export const shareActive = (r: ShareRow, now = new Date().toISOString()) =>
  !r.revokedAt && (!r.expiresAt || r.expiresAt > now);
