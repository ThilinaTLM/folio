/** `GET /api/folders/:id/zip`: a streamed zip of a folder subtree, limited to MAX_BUNDLE_BYTES (100 MB). */
import { BUNDLE_CONTENT_TYPE, BundleManifestSchema } from '@folio/shared';
import { and, isNull, sql } from 'drizzle-orm';
import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { files, folders, type FolderRow } from '../db/schema.ts';
import { err } from '../lib/http.ts';
import { subtreeIds } from '../lib/tree.ts';
import { assetKey, contentKey } from './blobs.ts';
import type { Ctx } from './files.ts';

interface Entry {
  path: string;
  /** R2 key; null for directories. */
  key: string | null;
  compress: boolean;
  mtime: Date;
  /** Bundle files expand into one entry per manifest path. */
  bundle?: { fileId: string; hash: string };
}

const TEXTISH = /^(text\/|application\/(json|xml|javascript|vnd\.jgraph)|image\/svg)/;

export async function zipFolder(
  ctx: Ctx,
  ownerId: string,
  folder: FolderRow,
  limit: number,
): Promise<Response> {
  const { db, env } = ctx;
  const subFolders = await db
    .select()
    .from(folders)
    .where(and(isNull(folders.deletedAt), sql`${folders.id} IN ${subtreeIds(folder.id)}`))
    .all();
  const subFiles = await db
    .select()
    .from(files)
    .where(and(isNull(files.deletedAt), sql`${files.folderId} IN ${subtreeIds(folder.id)}`))
    .all();
  const size = subFiles.reduce((n, f) => n + f.size, 0);
  if (size > limit)
    throw err('bundle_too_large', 'This folder is too large to download as one zip', {
      limit,
      size,
    });

  const paths = new Map<string, string>([[folder.id, '']]);
  const byId = new Map(subFolders.map((f) => [f.id, f]));
  const pathOf = (id: string): string => {
    const known = paths.get(id);
    if (known !== undefined) return known;
    const f = byId.get(id)!;
    const p = `${pathOf(f.parentId!)}${f.name}/`;
    paths.set(id, p);
    return p;
  };
  const queue: Entry[] = [];
  for (const f of subFolders)
    if (f.id !== folder.id)
      queue.push({ path: pathOf(f.id), key: null, compress: false, mtime: new Date(f.updatedAt) });
  for (const f of subFiles) {
    const path = pathOf(f.folderId) + f.name;
    if (f.contentType === BUNDLE_CONTENT_TYPE) {
      queue.push({
        path,
        key: null,
        compress: false,
        mtime: new Date(f.updatedAt),
        bundle: { fileId: f.id, hash: f.hash },
      });
    } else {
      queue.push({
        path,
        key: contentKey(f.id, f.hash),
        compress: TEXTISH.test(f.contentType),
        mtime: new Date(f.updatedAt),
      });
    }
  }

  let current: {
    file: ZipDeflate | ZipPassThrough;
    reader: ReadableStreamDefaultReader<Uint8Array> | null;
  } | null = null;
  const zip = new Zip();
  let produced = false;
  let finished = false;
  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      zip.ondata = (e, chunk, final) => {
        if (e) return ctrl.error(e);
        ctrl.enqueue(chunk);
        produced = true;
        if (final) {
          finished = true;
          ctrl.close();
        }
      };
    },
    async pull() {
      // A pull that enqueues nothing is never retried by the stream, so loop until a chunk is out.
      produced = false;
      while (!produced && !finished) await step();
    },
    cancel() {
      void current?.reader?.cancel();
    },
  });

  async function step(): Promise<void> {
    {
      if (!current) {
        const entry = queue.shift();
        if (!entry) return void zip.end();
        if (entry.bundle) {
          const m = await env.BUCKET.get(contentKey(entry.bundle.fileId, entry.bundle.hash));
          const parsed = m ? BundleManifestSchema.safeParse(await m.json()) : null;
          if (parsed?.success) {
            for (const [p, e] of Object.entries(parsed.data).reverse()) {
              queue.unshift({
                path: `${entry.path}/${p}`,
                key: assetKey(entry.bundle.fileId, e.sha256),
                compress: TEXTISH.test(e.content_type),
                mtime: entry.mtime,
              });
            }
          }
          return;
        }
        const file = entry.compress
          ? new ZipDeflate(entry.path, { level: 6 })
          : new ZipPassThrough(entry.path);
        zip.add(file);
        const obj = entry.key ? await env.BUCKET.get(entry.key) : null;
        if (!obj) {
          file.push(new Uint8Array(0), true); // directory, or a missing blob: an empty entry
          return;
        }
        current = { file, reader: obj.body.getReader() };
        return;
      }
      const { done, value } = await current.reader!.read();
      if (done) {
        current.file.push(new Uint8Array(0), true);
        current = null;
      } else {
        current.file.push(value);
      }
    }
  }
  const name = `${folder.name || 'folio'}.zip`;
  return new Response(stream, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
