/** A small tree for tests. */
import type { FileItem, Folder } from './types.ts';
import type { Tree } from './tree.ts';

export const ROOT = 'd_ROOT';
const t = '2026-01-01T00:00:00.000Z';

export const folder = (
  id: string,
  parentId: string | null,
  name: string,
  extra: Partial<Folder> = {},
): Folder => ({
  id,
  type: 'folder',
  parentId,
  name,
  createdAt: t,
  updatedAt: t,
  updatedBy: '',
  ...extra,
});
export const file = (
  id: string,
  folderId: string,
  name: string,
  extra: Partial<FileItem> = {},
): FileItem => ({
  id,
  type: 'file',
  folderId,
  name,
  kind: name.endsWith('.md') ? 'markdown' : 'file',
  hash: 'h'.repeat(64),
  size: 10,
  contentType: 'text/plain',
  createdAt: t,
  updatedAt: t,
  updatedBy: '',
  ...extra,
});

/** /docs (d_DOCS) { a.md, sub (d_SUB) { b.md } }, /pics (d_PICS) {} */
export function sampleTree(): Tree {
  const folders = [
    folder(ROOT, null, ''),
    folder('d_DOCS', ROOT, 'docs'),
    folder('d_SUB', 'd_DOCS', 'sub'),
    folder('d_PICS', ROOT, 'pics'),
  ];
  const files = [file('f_A', 'd_DOCS', 'a.md'), file('f_B', 'd_SUB', 'b.md')];
  return {
    rootId: ROOT,
    folders: new Map(folders.map((f) => [f.id, f])),
    files: new Map(files.map((f) => [f.id, f])),
    shares: [],
  };
}
