/** The persisted tree snapshot (IndexedDB), one record per user. Content and pending ops are never stored. */
import type { Snapshot } from './tree.ts';
import { inShowcase } from '#lib/showcase.ts';
import type { FileItem, Folder, Limits, ShareMarker, User } from './types.ts';

const DB = 'folio';
const STORE = 'snapshots';
const LAST_USER = 'folio.last-user';

interface Record_ {
  userId: string;
  user: User;
  limits: Limits;
  rev: number;
  folders: Folder[];
  files: FileItem[];
  shares: ShareMarker[];
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'userId' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(
  mode: IDBTransactionMode,
  f: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const r = f(t.objectStore(STORE));
      t.oncomplete = () => resolve(r.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export interface Cached {
  user: User;
  limits: Limits;
  snapshot: Snapshot;
}

export const lastUserId = () =>
  typeof localStorage === 'undefined' ? null : localStorage.getItem(LAST_USER);

export async function readCache(userId: string | null = lastUserId()): Promise<Cached | null> {
  if (!userId || typeof indexedDB === 'undefined' || inShowcase) return null;
  try {
    const r = await tx<Record_ | undefined>('readonly', (s) => s.get(userId));
    if (!r) return null;
    return {
      user: r.user,
      limits: r.limits,
      snapshot: {
        rev: r.rev,
        tree: {
          rootId: r.user.rootFolderId,
          folders: new Map(r.folders.map((f) => [f.id, f])),
          files: new Map(r.files.map((f) => [f.id, f])),
          shares: r.shares,
        },
      },
    };
  } catch {
    return null;
  }
}

let writing: ReturnType<typeof setTimeout> | null = null;

/** Debounced write of the latest snapshot. */
export function writeCache(user: User, limits: Limits, snapshot: Snapshot) {
  if (typeof indexedDB === 'undefined' || inShowcase) return;
  if (writing) clearTimeout(writing);
  writing = setTimeout(() => {
    writing = null;
    const rec: Record_ = {
      userId: user.id,
      user,
      limits,
      rev: snapshot.rev,
      folders: [...snapshot.tree.folders.values()],
      files: [...snapshot.tree.files.values()],
      shares: [...snapshot.tree.shares],
    };
    localStorage.setItem(LAST_USER, user.id);
    void tx('readwrite', (s) => s.put(rec)).catch(() => {});
  }, 300);
}

/** Logout, a 401, or a different user. */
export async function clearCache() {
  if (inShowcase) return;
  if (writing) clearTimeout(writing);
  writing = null;
  if (typeof localStorage !== 'undefined') localStorage.removeItem(LAST_USER);
  if (typeof indexedDB === 'undefined') return;
  try {
    await tx('readwrite', (s) => s.clear());
  } catch {
    /* nothing to clear */
  }
}
