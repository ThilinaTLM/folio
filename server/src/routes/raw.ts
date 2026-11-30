/** `GET /raw/t/<signed>/<path>`: sandboxed user content on the user-content host. No cookies are read or set. */
import { BUNDLE_CONTENT_TYPE, BundleManifestSchema, type BundleManifest } from '@folio/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { files } from '../db/schema.ts';
import type { AppEnv } from '../env.ts';
import { safeEqual } from '../lib/util.ts';
import { assetKey, contentKey } from '../services/blobs.ts';
import { verifyRaw } from '../services/rawurl.ts';
import { dispositionFor, serveBlob } from '../services/serve.ts';

export const SANDBOX_CSP = 'sandbox allow-scripts allow-forms allow-popups allow-modals';
const SANDBOXED =
  /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|application\/xml|text\/xml)/i;

export const raw = new Hono<AppEnv>();

const notFound = () =>
  new Response('Not found', {
    status: 404,
    headers: { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' },
  });

/**
 * `wrangler dev` rewrites the Host header and `request.url` to the first configured route, so in local dev the
 * app and user-content origins cannot be told apart. `DEV_SKIP_HOST_CHECK=true` (set only in `.dev.vars`) turns the
 * host checks off; the signature still applies. In production the host is enforced.
 */
const hostChecksOff = (env: AppEnv['Bindings']) => env.DEV_SKIP_HOST_CHECK === 'true';
const hostOf = (req: Request) => req.headers.get('host') ?? new URL(req.url).host;

/** Is this request addressed to the user-content host? (Always false when host checks are off.) */
export const isUsercontentHost = (env: AppEnv['Bindings'], req: Request) =>
  !hostChecksOff(env) && hostOf(req) === new URL(env.USERCONTENT_ORIGIN).host;

/** May `/raw` content be served on this host? */
const rawHostAllowed = (env: AppEnv['Bindings'], req: Request) =>
  hostChecksOff(env) || hostOf(req) === new URL(env.USERCONTENT_ORIGIN).host;

/**
 * Parsed bundle manifests, per isolate. A manifest is immutable for its `(file id, hash)`, so this can never be stale;
 * it saves an R2 read and a parse on every asset request of a bundle page.
 */
const MANIFESTS_KEPT = 32;
const manifests = new Map<string, BundleManifest>();

async function manifestOf(
  bucket: R2Bucket,
  fileId: string,
  hash: string,
): Promise<BundleManifest | null> {
  const key = `${fileId}/${hash}`;
  const hit = manifests.get(key);
  if (hit) {
    manifests.delete(key);
    manifests.set(key, hit); // most recently used last
    return hit;
  }
  const m = await bucket.get(contentKey(fileId, hash));
  const parsed = m ? BundleManifestSchema.safeParse(await m.json().catch(() => null)) : null;
  if (!parsed?.success) return null;
  manifests.set(key, parsed.data);
  if (manifests.size > MANIFESTS_KEPT) manifests.delete(manifests.keys().next().value!);
  return parsed.data;
}

raw.on(['GET', 'HEAD'], '/t/:signed/*', async (c) => {
  const url = new URL(c.req.url);
  if (!rawHostAllowed(c.env, c.req.raw)) return notFound();
  const sig = await verifyRaw(c.env, c.req.param('signed'));
  if (!sig) return notFound();
  const file = await c.var.db
    .select()
    .from(files)
    .where(and(eq(files.id, sig.fileId), isNull(files.deletedAt)))
    .get();
  if (!file || !safeEqual(file.hash, sig.hash)) return notFound();

  const prefix = `/raw/t/${c.req.param('signed')}/`;
  let path = '';
  try {
    path = decodeURIComponent(url.pathname.slice(prefix.length));
  } catch {
    return notFound();
  }

  // The signed URL names the content hash, so its response never changes: the browser may keep it until the signature
  // expires, and reopening the file within that time (same URL, see `rawExpiry`) costs no request.
  const maxAge = Math.max(0, sig.exp - Math.floor(Date.now() / 1000));
  const common = { 'Cache-Control': `private, max-age=${maxAge}, immutable` };
  if (file.contentType === BUNDLE_CONTENT_TYPE) {
    const manifest = await manifestOf(c.env.BUCKET, file.id, file.hash);
    if (!manifest) return notFound();
    if (path === '' || path.endsWith('/')) path += 'index.html';
    const entry = manifest[path];
    if (!entry) return notFound();
    return serveBlob(c.env.BUCKET, c.req.raw, {
      key: assetKey(file.id, entry.sha256),
      contentType: entry.content_type,
      etag: entry.sha256,
      filename: path.split('/').pop()!,
      disposition: 'inline',
      headers: { ...common, 'Content-Security-Policy': SANDBOX_CSP },
    });
  }
  // A single file: any trailing path serves it.
  const disposition = dispositionFor(file.contentType);
  const headers: Record<string, string> = { ...common };
  if (SANDBOXED.test(file.contentType)) headers['Content-Security-Policy'] = SANDBOX_CSP;
  else if (disposition === 'attachment')
    headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
  return serveBlob(c.env.BUCKET, c.req.raw, {
    key: contentKey(file.id, file.hash),
    contentType: file.contentType,
    etag: file.hash,
    filename: file.name,
    disposition: SANDBOXED.test(file.contentType) && file.kind === 'html' ? 'inline' : disposition,
    headers,
  });
});

raw.all('*', () => notFound());
