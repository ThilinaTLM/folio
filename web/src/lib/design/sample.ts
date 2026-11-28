import type { FolderColor, TreeNode } from '#lib/folderColors.ts';
import type { FileKind } from '#lib/kinds.ts';

export const sampleTree: TreeNode[] = [
  {
    value: '/projects',
    label: 'projects',
    color: 'blue',
    emoji: '🚀',
    children: [
      {
        value: '/projects/acme',
        label: 'acme',
        color: 'pink',
        children: [
          { value: '/projects/acme/q3-review.md', label: 'q3-review.md' },
          { value: '/projects/acme/architecture.excalidraw', label: 'architecture.excalidraw' },
          { value: '/projects/acme/budget.csv', label: 'budget.csv' },
        ],
      },
      { value: '/projects/globex', label: 'globex', color: 'teal', children: [] },
    ],
  },
  {
    value: '/research',
    label: 'research',
    color: 'purple',
    emoji: '🔮',
    children: [{ value: '/research/notes.md', label: 'notes.md' }],
  },
  { value: '/readme.md', label: 'readme.md' },
];

export interface Entry {
  name: string;
  type: 'folder' | 'file';
  kind?: FileKind;
  color?: FolderColor;
  emoji?: string;
  description?: string;
  meta: string;
  pinned?: boolean;
}

export const folderEntries: Entry[] = [
  { name: 'q3-review.md', type: 'file', kind: 'markdown', meta: '12 KB · 2h ago', pinned: true },
  {
    name: 'architecture.excalidraw',
    type: 'file',
    kind: 'excalidraw',
    meta: '48 KB · yesterday',
    pinned: true,
  },
  {
    name: 'onboarding.form.yaml',
    type: 'file',
    kind: 'form',
    meta: '3 KB · 3 responses',
    pinned: true,
  },
  {
    name: 'designs',
    type: 'folder',
    color: 'purple',
    emoji: '🎨',
    description: 'Mockups and exports',
    meta: '14 items',
  },
  {
    name: 'meeting-notes',
    type: 'folder',
    color: 'yellow',
    emoji: '📝',
    description: 'Weekly sync notes',
    meta: '32 items',
  },
  { name: 'data', type: 'folder', color: 'green', meta: '5 items' },
  { name: 'archive', type: 'folder', color: 'gray', meta: '120 items' },
  { name: 'pipeline.drawio', type: 'file', kind: 'drawio', meta: '21 KB · 3d ago' },
  { name: 'budget.csv', type: 'file', kind: 'sheet', meta: '8 KB · 4d ago' },
  { name: 'report.html', type: 'file', kind: 'html', meta: '210 KB · last week' },
  { name: 'kickoff.png', type: 'file', kind: 'file', meta: '1.2 MB · last week' },
];
