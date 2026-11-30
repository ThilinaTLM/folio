import { z } from 'zod';

export const FILE_KINDS = ['markdown', 'excalidraw', 'drawio', 'sheet', 'html', 'file'] as const;
export type FileKind = (typeof FILE_KINDS)[number];
export const FileKindSchema = z.enum(FILE_KINDS);

/** Extension (lowercase, with dot) → kind. Anything else is `file`. */
export const EXTENSION_KINDS: Readonly<Record<string, FileKind>> = {
  '.md': 'markdown',
  '.excalidraw': 'excalidraw',
  '.drawio': 'drawio',
  '.csv': 'sheet',
  '.tsv': 'sheet',
  '.html': 'html',
  '.htm': 'html',
};

export function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i).toLowerCase() : '';
}

export function kindOf(name: string): FileKind {
  return EXTENSION_KINDS[extensionOf(name)] ?? 'file';
}

export const DEFAULT_CONTENT_TYPES: Readonly<Record<FileKind, string>> = {
  markdown: 'text/markdown; charset=utf-8',
  excalidraw: 'application/json',
  drawio: 'application/vnd.jgraph.mxfile',
  sheet: 'text/csv; charset=utf-8',
  html: 'text/html; charset=utf-8',
  file: 'application/octet-stream',
};

/** `.tsv` is a sheet too (tab-separated); every other sheet is `text/csv`. */
const TSV_CONTENT_TYPE = 'text/tab-separated-values; charset=utf-8';

const FILE_CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.zip': 'application/zip',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

/** Content type to store for a new file: by kind, or by extension for kind `file`. */
export function defaultContentType(kind: FileKind, name?: string): string {
  if (kind === 'sheet' && name && extensionOf(name) === '.tsv') return TSV_CONTENT_TYPE;
  if (kind === 'file' && name)
    return FILE_CONTENT_TYPES[extensionOf(name)] ?? DEFAULT_CONTENT_TYPES.file;
  return DEFAULT_CONTENT_TYPES[kind];
}

/** Minimal valid starting content per kind (the "New file" templates). */
export const TEMPLATES: Readonly<Record<FileKind, string>> = {
  markdown: '',
  excalidraw:
    JSON.stringify(
      {
        type: 'excalidraw',
        version: 2,
        source: 'folio',
        elements: [],
        appState: { viewBackgroundColor: '#ffffff' },
        files: {},
      },
      null,
      2,
    ) + '\n',
  drawio:
    '<mxfile><diagram id="page-1" name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>\n',
  sheet: ',,\n,,\n,,\n',
  html: '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Untitled</title>\n</head>\n<body>\n</body>\n</html>\n',
  file: '',
};

export function templateFor(kind: FileKind): string {
  return TEMPLATES[kind];
}

/**
 * Content types that may be served inline from the app (docs/architecture/security.md): images except SVG, PDF,
 * plain text, video. Everything else is `Content-Disposition: attachment` (or sandboxed).
 */
export function isInlineSafeContentType(contentType: string): boolean {
  const t = contentType.split(';')[0]!.trim().toLowerCase();
  if (t.startsWith('image/')) return t !== 'image/svg+xml' && !t.endsWith('+xml');
  return t === 'application/pdf' || t === 'text/plain' || t.startsWith('video/');
}
