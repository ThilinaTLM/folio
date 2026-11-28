/**
 * Uploads: drop, picker, paste. Not optimistic: a file shows up in the tree when the server has it, and the
 * transfer shows progress in `uploads`. Local checks run first (size limit from `/api/me`), naming file and limit.
 *
 * - a file                     -> `POST /api/files` (raw body)
 * - a dropped folder           -> its folders are created (optimistic), its files uploaded into them
 * - a folder with `index.html` -> an HTML bundle: hash every asset in the browser, upload the missing ones, commit the manifest
 * - a small `.zip` with `index.html` -> an HTML bundle through the server-side unzip
 */
import { toast } from '@ui-sdk/svelte/toast';
import { newId, kindOf, defaultContentType, type BundleManifest } from '@folio/shared';
import { ApiError, errorTitle } from './api.ts';
import { remember } from './content.ts';
import * as ep from './endpoints.ts';
import { store } from './store.svelte.ts';
import { formatBytes } from './tree.ts';
import type { Id } from './types.ts';

export interface UploadItem {
  id: string;
  name: string;
  loaded: number;
  total: number;
  status: 'queued' | 'uploading' | 'done' | 'failed';
  error?: string;
}

class Uploads {
  items = $state<UploadItem[]>([]);
  get active() {
    return this.items.filter((i) => i.status === 'queued' || i.status === 'uploading');
  }
  add(name: string, total: number): UploadItem {
    this.items.push({ id: crypto.randomUUID(), name, loaded: 0, total, status: 'queued' });
    return this.items.at(-1)!;
  }
  dismiss(id: string) {
    this.items = this.items.filter((i) => i.id !== id);
  }
  clearDone() {
    this.items = this.items.filter(
      (i) => i.status === 'queued' || i.status === 'uploading' || i.status === 'failed',
    );
  }
}
export const uploads = new Uploads();

/** A file with the path it had inside a dropped folder (`''` for a plain file). */
export interface Entry {
  file: File;
  /** `dir/sub/file.txt` relative to the drop, or just the name. */
  path: string;
}

const MiB = 1024 * 1024;
const mb = (n: number) => (n >= MiB ? `${+(n / MiB).toFixed(1)} MB` : formatBytes(n));

function tooLarge(name: string, size: number, limit: number): ApiError {
  return new ApiError('file_too_large', `“${name}” is ${mb(size)}; the limit is ${mb(limit)}`, {
    local: true,
    details: { limit, size },
  });
}

function report(e: unknown, name: string) {
  const err = e instanceof ApiError ? e : new ApiError('unknown', String(e));
  toast.error(`Could not upload “${name}”`, {
    description: err.local || err.code !== 'unknown' ? err.message : errorTitle(err),
  });
  return err;
}

async function sha256(blob: Blob): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Names of the entries in a zip's central directory (no decompression). */
export async function zipEntryNames(zip: Blob): Promise<string[] | null> {
  const tail = new Uint8Array(await zip.slice(Math.max(0, zip.size - 70_000)).arrayBuffer());
  const v = new DataView(tail.buffer);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = v.getUint16(eocd + 10, true);
  const size = v.getUint32(eocd + 12, true);
  const offset = v.getUint32(eocd + 16, true);
  if (offset === 0xffffffff) return null; // zip64: leave it to a plain upload
  const dir = new DataView(await zip.slice(offset, offset + size).arrayBuffer());
  const names: string[] = [];
  const dec = new TextDecoder();
  let p = 0;
  for (let i = 0; i < count && p + 46 <= dir.byteLength; i++) {
    if (dir.getUint32(p, true) !== 0x02014b50) break;
    const n = dir.getUint16(p + 28, true);
    const x = dir.getUint16(p + 30, true);
    const c = dir.getUint16(p + 32, true);
    names.push(dec.decode(new Uint8Array(dir.buffer, dir.byteOffset + p + 46, n)));
    p += 46 + n + x + c;
  }
  return names;
}

/** Uploads loose files into a folder. Entries may carry a relative path; a top folder with `index.html` becomes a bundle. */
export async function uploadEntries(entries: Entry[], folderId: Id): Promise<void> {
  const limits = store.limits;
  // Group by top-level folder of the drop.
  const loose = entries.filter((e) => !e.path.includes('/'));
  const dirs = new Map<string, Entry[]>();
  for (const e of entries) {
    const i = e.path.indexOf('/');
    if (i < 0) continue;
    const top = e.path.slice(0, i);
    (dirs.get(top) ?? dirs.set(top, []).get(top)!).push({
      file: e.file,
      path: e.path.slice(i + 1),
    });
  }
  let done = 0;
  for (const e of loose) if (await uploadOne(e.file, folderId, limits)) done++;
  for (const [dir, inside] of dirs) {
    if (inside.some((e) => e.path === 'index.html')) {
      if (await uploadBundle(dir, inside, folderId)) done++;
      continue;
    }
    const top = store.createFolder({ parentId: folderId, name: store.uniqueName(folderId, dir) });
    if (!top.ok) {
      toast.error(top.error);
      continue;
    }
    for (const e of inside) {
      const parts = e.path.split('/');
      const rel = parts.slice(0, -1).join('/');
      const target = store.ensureFolders(rel, top.value.id);
      if (!target.ok) {
        toast.error(target.error);
        continue;
      }
      if (await uploadOne(e.file, target.value.id, limits)) done++;
    }
  }
  if (done) toast(done === 1 ? 'Uploaded 1 file' : `Uploaded ${done} files`);
}

/** One file. Returns whether it was uploaded. */
async function uploadOne(file: File, folderId: Id, limits = store.limits): Promise<boolean> {
  if (limits && file.size > limits.maxFileBytes) {
    toast.error(`Could not upload “${file.name}”`, {
      description: tooLarge(file.name, file.size, limits.maxFileBytes).message,
    });
    return false;
  }
  if (/\.zip$/i.test(file.name) && limits && file.size <= limits.maxZipUploadBytes) {
    const names = await zipEntryNames(file).catch(() => null);
    if (names?.includes('index.html')) return uploadZipBundle(file, folderId);
  }
  const name = store.uniqueName(folderId, file.name);
  const kind = kindOf(name);
  const id = newId('f');
  const item = uploads.add(name, file.size);
  try {
    await store.task(async () => {
      item.status = 'uploading';
      const r = await ep.createFileRaw(
        { id, folder_id: folderId, name },
        file,
        file.type || defaultContentType(kind, name),
        {
          onProgress: (l, t) => ((item.loaded = l), (item.total = t)),
        },
      );
      remember(id, r.file.hash, file);
      return { rev: r.rev, effect: { upsert: [r.file] } };
    });
    item.status = 'done';
    return true;
  } catch (e) {
    item.status = 'failed';
    item.error = report(e, name).message;
    return false;
  }
}

const bundleName = (dir: string) => `${dir.replace(/\.zip$/i, '')}.html`;
const PLACEHOLDER = '<!doctype html>\n<title>bundle</title>\n';

async function uploadZipBundle(zip: File, folderId: Id): Promise<boolean> {
  const name = store.uniqueName(folderId, bundleName(zip.name));
  const id = newId('f');
  const item = uploads.add(name, zip.size);
  try {
    await store.task(async () => {
      item.status = 'uploading';
      const created = await ep.createFileRaw(
        { id, folder_id: folderId, name },
        new Blob([PLACEHOLDER]),
        'text/html; charset=utf-8',
      );
      const r = await ep.putZipBundle(id, zip, {
        onProgress: (l, t) => ((item.loaded = l), (item.total = t)),
      });
      void created;
      return { rev: r.rev, effect: { upsert: [r.file] } };
    });
    item.status = 'done';
    return true;
  } catch (e) {
    item.status = 'failed';
    item.error = report(e, name).message;
    return false;
  }
}

/** The per-asset flow: hash in the browser, upload only what the server lacks, commit the manifest. */
async function uploadBundle(dir: string, entries: Entry[], folderId: Id): Promise<boolean> {
  const limits = store.limits;
  const total = entries.reduce((n, e) => n + e.file.size, 0);
  const name = store.uniqueName(folderId, bundleName(dir));
  if (limits) {
    const big = entries.find((e) => e.file.size > limits.maxFileBytes);
    if (big) {
      toast.error(`Could not upload “${dir}”`, {
        description: tooLarge(big.path, big.file.size, limits.maxFileBytes).message,
      });
      return false;
    }
    if (total > limits.maxBundleBytes) {
      toast.error(`Could not upload “${dir}”`, {
        description: `The folder is ${mb(total)}; the bundle limit is ${mb(limits.maxBundleBytes)}`,
      });
      return false;
    }
  }
  const id = newId('f');
  const item = uploads.add(name, total);
  try {
    await store.task(async () => {
      item.status = 'uploading';
      const index = entries.find((e) => e.path === 'index.html')!;
      const manifest: BundleManifest = {};
      const byHash = new Map<string, Entry>();
      for (const e of entries) {
        const hash = await sha256(e.file);
        manifest[e.path] = {
          sha256: hash,
          size: e.file.size,
          content_type: e.file.type || defaultContentType('file', e.path),
        };
        byHash.set(hash, e);
      }
      await ep.createFileRaw(
        { id, folder_id: folderId, name },
        index.file,
        'text/html; charset=utf-8',
      );
      const missing = await ep.missingAssets(id, [...byHash.keys()]);
      let sent = total - missing.reduce((n, h) => n + byHash.get(h)!.file.size, 0);
      item.loaded = sent;
      const queue = [...missing];
      const worker = async () => {
        for (let h = queue.shift(); h; h = queue.shift()) {
          const e = byHash.get(h)!;
          let last = 0;
          await ep.putAsset(id, h, e.file, manifest[e.path]!.content_type, {
            onProgress: (l) => ((item.loaded += l - last), (last = l)),
          });
          sent += e.file.size - last;
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      const r = await ep.commitBundle(id, manifest);
      return { rev: r.rev, effect: { upsert: [r.file] } };
    });
    item.status = 'done';
    return true;
  } catch (e) {
    item.status = 'failed';
    item.error = report(e, name).message;
    return false;
  }
}

// ---- gathering files ------------------------------------------------------------------------

function readEntries(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader();
  const all: FileSystemEntry[] = [];
  return new Promise((resolve, reject) => {
    const next = () =>
      reader.readEntries((batch) => {
        if (!batch.length) return resolve(all);
        all.push(...batch);
        next();
      }, reject);
    next();
  });
}

async function walk(entry: FileSystemEntry, prefix: string, out: Entry[]) {
  if (entry.isFile) {
    const file = await new Promise<File>((res, rej) =>
      (entry as FileSystemFileEntry).file(res, rej),
    );
    out.push({ file, path: prefix + entry.name });
  } else if (entry.isDirectory) {
    for (const child of await readEntries(entry as FileSystemDirectoryEntry))
      await walk(child, `${prefix}${entry.name}/`, out);
  }
}

/** Files (and folders) from a drop or a paste. */
export async function entriesFromTransfer(dt: DataTransfer): Promise<Entry[]> {
  const out: Entry[] = [];
  const roots: FileSystemEntry[] = [];
  const loose: File[] = [];
  for (const item of dt.items ?? []) {
    if (item.kind !== 'file') continue;
    const entry = item.webkitGetAsEntry?.();
    if (entry) roots.push(entry);
    else {
      const f = item.getAsFile();
      if (f) loose.push(f);
    }
  }
  if (!roots.length && !loose.length) loose.push(...dt.files);
  for (const r of roots) await walk(r, '', out);
  for (const f of loose) out.push({ file: f, path: f.name });
  return out;
}

export async function uploadFromTransfer(dt: DataTransfer, folderId: Id) {
  const entries = await entriesFromTransfer(dt);
  if (entries.length) await uploadEntries(entries, folderId);
}

/** Opens the system picker. `directory` picks a folder (the path comes from `webkitRelativePath`). */
export function pickAndUpload(folderId: Id, directory = false) {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  if (directory) input.webkitdirectory = true;
  input.onchange = () => {
    const files = [...(input.files ?? [])];
    void uploadEntries(
      files.map((file) => ({
        file,
        path: directory ? file.webkitRelativePath || file.name : file.name,
      })),
      folderId,
    );
  };
  input.click();
}

/** Paste handler: uploads pasted files/images into the folder. Returns whether it took the event. */
export function pasteFiles(e: ClipboardEvent, folderId: Id): boolean {
  const files = [...(e.clipboardData?.files ?? [])];
  if (!files.length) return false;
  e.preventDefault();
  void uploadEntries(
    files.map((file) => ({ file, path: file.name })),
    folderId,
  );
  return true;
}
