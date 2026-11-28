/** Maps each queued op to its HTTP request and the reply to an `Effect` on the snapshot. */
import { idPrefix, type FileDto, type FolderDto, type RestoreResponse } from '@folio/shared';
import { request, upload } from './api.ts';
import { fileFromDto, folderFromDto, itemFromDto } from './map.ts';
import type { Reply } from './engine.ts';
import type { Op } from './tree.ts';

const isFolder = (id: string) => idPrefix(id) === 'd';
const base = (id: string) => (isFolder(id) ? `/api/folders/${id}` : `/api/files/${id}`);

export async function send(op: Op): Promise<Reply> {
  switch (op.type) {
    case 'createFolder': {
      const r = await request<FolderDto>('/api/folders', {
        method: 'POST',
        json: {
          id: op.id,
          parent_id: op.parentId,
          name: op.name,
          color: op.color,
          icon: op.icon,
          description: op.description,
        },
      });
      return { rev: r.rev, effect: { upsert: [folderFromDto(r.data)] } };
    }
    case 'createFile': {
      const body = typeof op.content === 'string' ? new Blob([op.content]) : op.content;
      const r = await upload<FileDto>('/api/files', body, {
        method: 'POST',
        query: { id: op.id, folder_id: op.folderId, name: op.name },
        headers: { 'Content-Type': op.contentType },
      });
      return { rev: r.rev, effect: { upsert: [fileFromDto(r.data)] } };
    }
    case 'rename':
    case 'move':
    case 'pin':
    case 'meta': {
      const folder = isFolder(op.id);
      let json: Record<string, unknown>;
      if (op.type === 'rename') json = { name: op.name };
      else if (op.type === 'move')
        json = folder ? { parent_id: op.parentId } : { folder_id: op.parentId };
      else if (op.type === 'pin') json = { pinned: op.pinned };
      else json = { ...op.patch };
      const r = await request<FolderDto | FileDto>(base(op.id), { method: 'PATCH', json });
      return {
        rev: r.rev,
        effect: {
          upsert: [folder ? folderFromDto(r.data as FolderDto) : fileFromDto(r.data as FileDto)],
        },
      };
    }
    case 'copy': {
      const folder = isFolder(op.srcId);
      const r = await request<
        FileDto | { folders: FolderDto[]; files: FileDto[]; folder?: FolderDto }
      >(`${base(op.srcId)}/copy`, {
        method: 'POST',
        json: folder
          ? { id: op.id, parent_id: op.parentId, name: op.name }
          : { id: op.id, folder_id: op.parentId, name: op.name },
      });
      if (folder) {
        const d = r.data as { folders: FolderDto[]; files: FileDto[]; folder?: FolderDto };
        const folders = [...(d.folder ? [d.folder] : []), ...(d.folders ?? [])];
        return {
          rev: r.rev,
          effect: { upsert: [...folders.map(folderFromDto), ...(d.files ?? []).map(fileFromDto)] },
        };
      }
      return { rev: r.rev, effect: { upsert: [fileFromDto(r.data as FileDto)] } };
    }
    case 'trash': {
      const r = await request(base(op.id), { method: 'DELETE' });
      return { rev: r.rev, effect: { remove: [op.id] } };
    }
    case 'restore': {
      const r = await request<RestoreResponse>(`/api/trash/${op.id}/restore`, { method: 'POST' });
      const d = r.data;
      return {
        rev: r.rev,
        effect: {
          upsert: d ? [itemFromDto(d.item)] : [],
          stale: !d || d.count > 1 || d.restored_to_root,
        },
      };
    }
    case 'deleteForever': {
      // One trashed item: a file, or a folder with everything trashed in its batch.
      const r = await request(`/api/trash/${op.id}`, { method: 'DELETE' });
      return { rev: r.rev };
    }
    case 'emptyTrash': {
      const r = await request('/api/trash', { method: 'DELETE' });
      return { rev: r.rev };
    }
  }
}
