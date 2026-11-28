export type FileKind = 'markdown' | 'excalidraw' | 'drawio' | 'sheet' | 'form' | 'html' | 'file';

export interface KindInfo {
  kind: FileKind;
  label: string;
  /** Matching extensions; `*` = anything else. */
  extensions: string[];
  /** Semantic color token */
  token: string;
  description: string;
}

/** File kinds from docs/proposals/0001-folio.md §4. */
export const kinds: KindInfo[] = [
  {
    kind: 'markdown',
    label: 'Markdown',
    extensions: ['.md'],
    token: '--color-kind-markdown',
    description: 'GFM documents, rendered with Mermaid, KaTeX and code highlighting.',
  },
  {
    kind: 'excalidraw',
    label: 'Excalidraw',
    extensions: ['.excalidraw'],
    token: '--color-kind-excalidraw',
    description: 'Hand-drawn style whiteboard scenes (JSON).',
  },
  {
    kind: 'drawio',
    label: 'draw.io',
    extensions: ['.drawio'],
    token: '--color-kind-drawio',
    description: 'Diagrams as draw.io XML (mxfile).',
  },
  {
    kind: 'sheet',
    label: 'Sheet',
    extensions: ['.csv'],
    token: '--color-kind-sheet',
    description: 'Tabular data as RFC 4180 CSV, with A1 cell addressing.',
  },
  {
    kind: 'form',
    label: 'Form',
    extensions: ['.form.yaml'],
    token: '--color-kind-form',
    description: 'Forms that collect anonymous responses through a link.',
  },
  {
    kind: 'html',
    label: 'HTML',
    extensions: ['.html', 'dir/.zip with index.html'],
    token: '--color-kind-html',
    description: 'Single pages or bundles, shown in a sandboxed iframe.',
  },
  {
    kind: 'file',
    label: 'File',
    extensions: ['*'],
    token: '--color-kind-file',
    description: 'Anything else: images, PDF, text and video preview inline.',
  },
];

export function kindOf(name: string): FileKind {
  const n = name.toLowerCase();
  if (n.endsWith('.form.yaml')) return 'form';
  if (n.endsWith('.md')) return 'markdown';
  if (n.endsWith('.excalidraw')) return 'excalidraw';
  if (n.endsWith('.drawio')) return 'drawio';
  if (n.endsWith('.csv')) return 'sheet';
  if (n.endsWith('.html')) return 'html';
  return 'file';
}
