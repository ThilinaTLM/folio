import { SHARE_PATH_PREFIX, SHARE_TOKEN_PREFIX } from '@folio/shared';
import { usage } from './errors.ts';

export interface ShareRef {
  token: string;
  /** Origin (and path prefix) of the Folio instance, when the reference was a full link. */
  baseUrl?: string;
}

/** Does this value look like a share link or token (so `--share <x>` is guest mode and not `push --share`)? */
export function looksLikeShareRef(v: string): boolean {
  return v.startsWith(SHARE_TOKEN_PREFIX) || v.includes(SHARE_PATH_PREFIX + SHARE_TOKEN_PREFIX);
}

/** `https://host/s/fols_…` or a bare `fols_…` token. */
export function parseShareRef(v: string): ShareRef {
  const s = v.trim();
  if (s.startsWith(SHARE_TOKEN_PREFIX)) return { token: s };
  try {
    const u = new URL(s);
    const i = u.pathname.indexOf(SHARE_PATH_PREFIX);
    if (i >= 0) {
      const token = u.pathname.slice(i + SHARE_PATH_PREFIX.length).split('/')[0] ?? '';
      if (token.startsWith(SHARE_TOKEN_PREFIX))
        return { token, baseUrl: u.origin + u.pathname.slice(0, i) };
    }
  } catch {
    /* fall through */
  }
  throw usage('Not a share link: expected https://host/s/fols_… or a fols_… token');
}
