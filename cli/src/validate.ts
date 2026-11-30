import { kindOf, nameProblem, type Limits } from '@folio/shared';

const td = new TextDecoder('utf-8', { fatal: false });

/** Why `bytes` is not a valid `kind` of file for Folio, or null. A light check, not a schema validation. */
export function contentProblem(name: string, bytes: Uint8Array): string | null {
  const kind = kindOf(name);
  if (kind === 'excalidraw') {
    let data: unknown;
    try {
      data = JSON.parse(td.decode(bytes));
    } catch (e) {
      return `not valid JSON (${e instanceof Error ? e.message : 'parse error'})`;
    }
    const o = data as { type?: unknown; elements?: unknown } | null;
    if (!o || typeof o !== 'object' || o.type !== 'excalidraw')
      return 'Excalidraw files need "type": "excalidraw" at the top level';
    if (!Array.isArray(o.elements)) return 'Excalidraw files need an "elements" array';
    return null;
  }
  if (kind === 'drawio') {
    const text = td
      .decode(bytes)
      .replace(/^\uFEFF/, '')
      .replace(/<\?[\s\S]*?\?>/g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<!DOCTYPE[^>]*>/gi, '')
      .trim();
    const m = /^<(mxfile|mxGraphModel)(?=[\s/>])/.exec(text);
    if (!m) return 'draw.io files must be XML whose root element is <mxfile> or <mxGraphModel>';
    const tag = m[1]!;
    const openEnd = text.indexOf('>');
    const selfClosing = text[openEnd - 1] === '/';
    if (!selfClosing && !text.includes(`</${tag}>`)) return `the <${tag}> element is never closed`;
    return null;
  }
  return null;
}

export interface UploadCheck {
  validate: boolean;
  limits: Limits;
}

/** First problem found with uploading `bytes` as `name`, or null. */
export function uploadProblem(name: string, bytes: Uint8Array, opts: UploadCheck): string | null {
  const n = nameProblem(name);
  if (n) return `${n} ("${name}")`;
  if (bytes.byteLength > opts.limits.max_file_bytes)
    return `${bytes.byteLength} bytes is over the ${opts.limits.max_file_bytes} byte file limit`;
  if (opts.validate) {
    const c = contentProblem(name, bytes);
    if (c) return `${name}: ${c} (use --no-validate to upload anyway)`;
  }
  return null;
}
