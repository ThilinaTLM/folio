import DOMPurify from 'dompurify';
import { marked } from 'marked';

/** Inline Markdown (bold, code, links) for comment bodies, sanitized. */
export function inlineMd(src: string): string {
  return DOMPurify.sanitize(marked.parseInline(src, { gfm: true, async: false }) as string, { ADD_ATTR: ['target'] });
}

/** `folio comments <path> --unresolved --json` and friends. */
export const quote = (path: string) => (/[\s'"]/.test(path) ? `'${path.replaceAll("'", "'\\''")}'` : path);
