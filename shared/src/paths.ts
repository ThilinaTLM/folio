/** Paths are `/`-separated, absolute, case-sensitive; `/` is the user's root folder. */

/** Split into non-empty segments (no normalization of `.`/`..`). */
export function splitPath(path: string): string[] {
  return path.split('/').filter(Boolean);
}

/** Collapse repeated slashes, resolve `.` and `..` (never above root), drop trailing slash. Always absolute. */
export function normalizePath(path: string): string {
  const out: string[] = [];
  for (const seg of splitPath(path)) {
    if (seg === '.') continue;
    if (seg === '..') out.pop();
    else out.push(seg);
  }
  return '/' + out.join('/');
}

export function joinPath(...parts: string[]): string {
  return normalizePath(parts.join('/'));
}

export function parentPath(path: string): string {
  const segs = splitPath(normalizePath(path));
  return '/' + segs.slice(0, -1).join('/');
}

export function basename(path: string): string {
  return splitPath(normalizePath(path)).at(-1) ?? '';
}

/** `/a/b` → `{ parent: '/a', name: 'b' }`; root → `{ parent: '/', name: '' }`. */
export function splitParent(path: string): { parent: string; name: string } {
  return { parent: parentPath(path), name: basename(path) };
}
