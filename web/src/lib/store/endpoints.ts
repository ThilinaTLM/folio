/** Typed wrappers over the HTTP API (contract: shared/src/api.ts). Everything here returns client (camelCase) types. */
import type {
  AdminUsersResponse,
  AdminUserDto,
  CreateApiTokenResponse,
  ListApiTokensResponse,
  ContentSaveResponse,
  CreateInviteResponse,
  CreateShareResponse,
  FileDto,
  FolderDto,
  ListSharesResponse,
  MeResponse,
  PublicShareResponse,
  RawUrlResponse,
  ShareDto,
  TrashListResponse,
  TreeResponse,
  AssetsMissingResponse,
  BundleManifest,
} from '@folio/shared';
import { request, requestRaw, upload, ApiError, type UploadOptions } from './api.ts';
import {
  adminUserFromDto,
  apiTokenFromDto,
  fileFromDto,
  folderFromDto,
  inviteFromDto,
  limitsFromDto,
  markerFromDto,
  shareFromDto,
  trashEntryFromDto,
  userFromDto,
} from './map.ts';
import type { SignedUrl } from './rawurl.ts';
import { emptyTree, type Snapshot, type Tree } from './tree.ts';
import type {
  FileItem,
  Id,
  Limits,
  Share,
  ApiToken,
  ApiTokenScope,
  SharePermission,
  TrashEntry,
  User,
  AdminUser,
  Invite,
} from './types.ts';

// ---- auth -----------------------------------------------------------------------------------

export interface Me {
  user: User;
  limits: Limits;
}
const meFrom = (d: MeResponse): Me => ({
  user: userFromDto(d.user),
  limits: limitsFromDto(d.limits),
});

/** `null` when signed out. Does not trigger the 401 redirect (the caller decides). */
export async function getMe(): Promise<Me | null> {
  try {
    return meFrom((await request<MeResponse>('/api/me', { anonymous: true })).data);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
}
export const login = async (email: string, password: string) =>
  meFrom(
    (
      await request<MeResponse>('/api/auth/login', {
        method: 'POST',
        json: { email, password },
        anonymous: true,
      })
    ).data,
  );
export const logout = () => request('/api/auth/logout', { method: 'POST', anonymous: true });
export const acceptInvite = async (token: string, name: string, password: string) =>
  meFrom(
    (
      await request<MeResponse>('/api/auth/accept-invite', {
        method: 'POST',
        json: { token, name, password },
        anonymous: true,
      })
    ).data,
  );
export const updateProfile = async (patch: { name?: string; email?: string }) =>
  userFromDto((await request<MeResponse>('/api/me', { method: 'PATCH', json: patch })).data.user);
export const changePassword = (current: string, next: string) =>
  request('/api/me/password', {
    method: 'POST',
    json: { current_password: current, new_password: next },
  });

// ---- API tokens (cookie session only; not part of the tree) ---------------------------------

export async function listApiTokens(): Promise<ApiToken[]> {
  return (await request<ListApiTokensResponse>('/api/tokens')).data.tokens.map(apiTokenFromDto);
}
export async function createApiToken(body: {
  name: string;
  scope: ApiTokenScope;
  expiresAt?: string | null;
}) {
  const d = (
    await request<CreateApiTokenResponse>('/api/tokens', {
      method: 'POST',
      json: { name: body.name, scope: body.scope, expires_at: body.expiresAt ?? undefined },
    })
  ).data;
  return { apiToken: apiTokenFromDto(d.api_token), token: d.token };
}
export const revokeApiToken = (id: Id) => request(`/api/tokens/${id}`, { method: 'DELETE' });

// ---- tree -----------------------------------------------------------------------------------

export function treeFromDto(d: TreeResponse, rootId: Id): Snapshot {
  return {
    rev: d.rev,
    tree: {
      rootId,
      folders: new Map(d.folders.map((f) => [f.id, folderFromDto(f)])),
      files: new Map(d.files.map((f) => [f.id, fileFromDto(f)])),
      shares: d.shares.map(markerFromDto),
    },
  };
}

/** Conditional `GET /api/tree`. */
export async function fetchTree(known: number | null, rootId: Id): Promise<Snapshot | 'unchanged'> {
  const res = await request<TreeResponse>('/api/tree', {
    headers: known === null ? {} : { 'If-None-Match': `"${known}"` },
  });
  if (res.status === 304) return 'unchanged';
  return treeFromDto(res.data, rootId);
}

export function rootOf(d: { folders: FolderDto[] }): Id {
  return d.folders.find((f) => f.parent_id === null)?.id ?? '';
}

// ---- content --------------------------------------------------------------------------------

export interface Fetched {
  /** Null on `304`: the caller's copy is current. */
  blob: Blob | null;
  hash: string;
  contentType: string;
}

/** `GET …/content` with ETag revalidation. `base` is `/api/files/:id` or `/api/public/:token/files/:id`. */
export async function fetchContent(
  base: string,
  etag?: string,
  anonymous = false,
): Promise<Fetched> {
  const res = await requestRaw(`${base}/content`, {
    headers: etag ? { 'If-None-Match': `"${etag}"` } : {},
    anonymous,
  });
  const hash = (res.headers.get('ETag') ?? '').replace(/^W\//, '').replace(/"/g, '') || etag || '';
  if (res.status === 304) return { blob: null, hash, contentType: '' };
  return { blob: await res.blob(), hash, contentType: res.headers.get('Content-Type') ?? '' };
}

export async function saveContent(
  base: string,
  body: Blob | string,
  contentType: string,
  opts: UploadOptions & { anonymous?: boolean } = {},
) {
  const res = await upload<ContentSaveResponse>(
    `${base}/content`,
    typeof body === 'string' ? new Blob([body]) : body,
    {
      ...opts,
      method: 'PUT',
      headers: { 'Content-Type': contentType, ...opts.headers },
    },
  );
  return { file: fileFromDto(res.data.file), unchanged: res.data.unchanged, rev: res.rev };
}

/** A short-lived signed URL on the user-content origin (absolute). */
export async function rawUrl(base: string, anonymous = false): Promise<SignedUrl> {
  const d = (await request<RawUrlResponse>(`${base}/raw-url`, { method: 'POST', anonymous })).data;
  return { url: d.url, expiresAt: new Date(d.expires_at).getTime() };
}

export async function createFileRaw(
  query: { id?: string; folder_id: string; name: string; kind?: string },
  body: Blob,
  contentType: string,
  opts: UploadOptions = {},
  base = '/api/files',
) {
  const res = await upload<FileDto>(base, body, {
    ...opts,
    method: 'POST',
    query,
    headers: { 'Content-Type': contentType },
  });
  return { file: fileFromDto(res.data), rev: res.rev };
}

// ---- HTML bundles ---------------------------------------------------------------------------

export async function missingAssets(fileId: Id, hashes: string[]): Promise<string[]> {
  return (
    await request<AssetsMissingResponse>(`/api/files/${fileId}/assets/missing`, {
      method: 'POST',
      json: { hashes },
    })
  ).data.missing;
}
export const putAsset = (
  fileId: Id,
  hash: string,
  body: Blob,
  contentType: string,
  opts: UploadOptions = {},
) =>
  upload(`/api/files/${fileId}/assets/${hash}`, body, {
    ...opts,
    method: 'PUT',
    headers: { 'Content-Type': contentType },
  });
export async function commitBundle(fileId: Id, manifest: BundleManifest) {
  const res = await request<ContentSaveResponse>(`/api/files/${fileId}/bundle`, {
    method: 'PUT',
    json: manifest,
  });
  return { file: fileFromDto(res.data.file), rev: res.rev };
}
export async function putZipBundle(fileId: Id, zip: Blob, opts: UploadOptions = {}) {
  const res = await upload<ContentSaveResponse>(`/api/files/${fileId}/bundle`, zip, {
    ...opts,
    method: 'PUT',
    headers: { 'Content-Type': 'application/zip' },
  });
  return { file: fileFromDto(res.data.file), rev: res.rev };
}

// ---- trash ----------------------------------------------------------------------------------

export async function listTrash(): Promise<TrashEntry[]> {
  return (await request<TrashListResponse>('/api/trash')).data.entries.map(trashEntryFromDto);
}

// ---- shares ---------------------------------------------------------------------------------

export async function listShares(target?: Id): Promise<Share[]> {
  return (await request<ListSharesResponse>('/api/shares', { query: { target } })).data.shares.map(
    shareFromDto,
  );
}
export async function createShare(body: {
  targetId: Id;
  permission: SharePermission;
  label?: string | null;
  expiresAt?: string | null;
  reuse?: boolean;
}) {
  const res = await request<CreateShareResponse>('/api/shares', {
    method: 'POST',
    json: {
      target_id: body.targetId,
      permission: body.permission,
      label: body.label ?? undefined,
      expires_at: body.expiresAt ?? undefined,
      reuse: body.reuse,
    },
  });
  return {
    share: shareFromDto(res.data.share),
    token: res.data.token,
    reused: res.data.reused,
    rev: res.rev,
  };
}
export async function patchShare(
  id: Id,
  patch: { permission?: SharePermission; label?: string | null; expiresAt?: string | null },
) {
  const res = await request<ShareDto>(`/api/shares/${id}`, {
    method: 'PATCH',
    json: { permission: patch.permission, label: patch.label, expires_at: patch.expiresAt },
  });
  return { share: shareFromDto(res.data), rev: res.rev };
}
export async function revokeShare(id: Id) {
  const res = await request(`/api/shares/${id}`, { method: 'DELETE' });
  return { rev: res.rev };
}

// ---- admin ----------------------------------------------------------------------------------

export async function adminUsers(): Promise<{ users: AdminUser[]; invites: Invite[] }> {
  const d = (await request<AdminUsersResponse>('/api/admin/users')).data;
  return { users: d.users.map(adminUserFromDto), invites: d.invites.map(inviteFromDto) };
}
export async function createInvite(email: string, note: string | null, days: number) {
  const d = (
    await request<CreateInviteResponse>('/api/admin/invites', {
      method: 'POST',
      json: { email, note: note || null, expires_in_days: days },
    })
  ).data;
  return { invite: inviteFromDto(d.invite), token: d.token, acceptUrl: d.accept_url };
}
export interface InviteInfo {
  email: string;
  note?: string;
  invitedBy: string;
  expiresAt: string;
}
/** Who invited this person (for the accept page). `invite_invalid` (404) when unknown, expired or used. */
export async function inviteInfo(token: string): Promise<InviteInfo> {
  const d = (
    await request<{
      email: string;
      note: string | null;
      invited_by_name: string;
      expires_at: string;
    }>(`/api/auth/invite/${encodeURIComponent(token)}`, { anonymous: true })
  ).data;
  return {
    email: d.email,
    note: d.note ?? undefined,
    invitedBy: d.invited_by_name,
    expiresAt: d.expires_at,
  };
}
export async function setRole(id: Id, role: 'admin' | 'member'): Promise<AdminUser> {
  return adminUserFromDto(
    (await request<AdminUserDto>(`/api/admin/users/${id}`, { method: 'PATCH', json: { role } }))
      .data,
  );
}
export const revokeInvite = (id: Id) => request(`/api/admin/invites/${id}`, { method: 'DELETE' });
export const removeUser = (id: Id) => request(`/api/admin/users/${id}`, { method: 'DELETE' });

// ---- public (share token) -------------------------------------------------------------------

export interface PublicShare {
  permission: SharePermission;
  targetType: 'file' | 'folder';
  expiresAt?: string;
  label?: string;
  /** The tree under (and including) the target; for a file share just that file. */
  tree: Tree;
  targetId: Id;
}

export async function fetchPublic(token: string): Promise<PublicShare> {
  const { data: d } = await request<PublicShareResponse>(
    `/api/public/${encodeURIComponent(token)}`,
    { anonymous: true },
  );
  const folders = new Map<Id, ReturnType<typeof folderFromDto>>();
  const files = new Map<Id, FileItem>();
  const root: Id = d.target.id;
  if (d.target.type === 'folder')
    folders.set(d.target.id, { ...folderFromDto(d.target), parentId: null });
  else files.set(d.target.id, fileFromDto(d.target));
  for (const f of d.tree?.folders ?? []) folders.set(f.id, folderFromDto(f));
  for (const f of d.tree?.files ?? []) files.set(f.id, fileFromDto(f));
  return {
    permission: d.share.permission,
    targetType: d.share.target_type,
    expiresAt: d.share.expires_at ?? undefined,
    label: d.share.label ?? undefined,
    tree: { ...emptyTree(d.target.type === 'folder' ? root : ''), folders, files },
    targetId: root,
  };
}
