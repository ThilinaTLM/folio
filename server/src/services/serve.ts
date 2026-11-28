import { isInlineSafeContentType } from '@folio/shared';

export interface ServeOptions {
  key: string;
  contentType: string;
  /** Strong validator (content hash). */
  etag: string;
  filename: string;
  /** `inline`, or `attachment` (forces a download). */
  disposition: 'inline' | 'attachment';
  /** Extra headers (CSP, Cache-Control overrides…). */
  headers?: Record<string, string>;
}

export function matchesEtag(req: Request, etag: string): boolean {
  const inm = req.headers.get('if-none-match');
  if (!inm) return false;
  return inm
    .split(',')
    .map((s) => s.trim().replace(/^W\//, ''))
    .some((t) => t === '*' || t === `"${etag}"`);
}

export const dispositionFor = (contentType: string): 'inline' | 'attachment' =>
  isInlineSafeContentType(contentType) ? 'inline' : 'attachment';

function contentDisposition(kind: 'inline' | 'attachment', filename: string): string {
  return `${kind}; filename*=UTF-8''${encodeURIComponent(filename).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`;
}

/** Stream an R2 object with ETag/304 and Range support. Every response carries `nosniff`. */
export async function serveBlob(
  bucket: R2Bucket,
  req: Request,
  o: ServeOptions,
): Promise<Response> {
  const base: Record<string, string> = {
    ETag: `"${o.etag}"`,
    'Cache-Control': 'private, no-cache',
    'X-Content-Type-Options': 'nosniff',
    ...o.headers,
  };
  if (matchesEtag(req, o.etag)) return new Response(null, { status: 304, headers: base });
  const wantsRange = req.headers.has('range');
  const obj = await bucket.get(o.key, wantsRange ? { range: req.headers } : undefined);
  if (!obj)
    return new Response('Not found', {
      status: 404,
      headers: { 'X-Content-Type-Options': 'nosniff' },
    });
  const headers = new Headers(base);
  headers.set('Content-Type', o.contentType);
  headers.set('Content-Disposition', contentDisposition(o.disposition, o.filename));
  headers.set('Accept-Ranges', 'bytes');
  let status = 200;
  const range = (
    obj as R2ObjectBody & { range?: { offset?: number; length?: number; suffix?: number } }
  ).range;
  if (
    wantsRange &&
    range &&
    (range.offset !== undefined || range.suffix !== undefined || range.length !== undefined)
  ) {
    const offset = range.offset ?? Math.max(0, obj.size - (range.suffix ?? obj.size));
    const length = range.length ?? obj.size - offset;
    status = 206;
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${obj.size}`);
    headers.set('Content-Length', String(length));
  } else {
    headers.set('Content-Length', String(obj.size));
  }
  return new Response(req.method === 'HEAD' ? null : obj.body, { status, headers });
}
