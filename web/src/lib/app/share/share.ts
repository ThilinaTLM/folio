/** Share link helpers shared by the dialog, the /shared page and the public view. */
import { store, type Item, type Share, type SharePermission } from '#lib/mock/index.ts';

export const HOUR = 3600_000;
export const DAY = 24 * HOUR;

export type ShareStatus = 'active' | 'expiring' | 'expired' | 'revoked';

export const permissions: { value: SharePermission; label: string; hint: string }[] = [
  { value: 'view', label: 'View', hint: 'Can read' },
  { value: 'comment', label: 'Comment', hint: 'Can read and comment' },
  { value: 'edit', label: 'Edit', hint: 'Can read, comment and edit' },
];

export const permissionTone = { view: 'neutral', comment: 'info', edit: 'accent' } as const;

export function shareStatus(s: Share, now = Date.now()): ShareStatus {
  if (s.revokedAt) return 'revoked';
  if (s.expiresAt) {
    const left = new Date(s.expiresAt).getTime() - now;
    if (left <= 0) return 'expired';
    if (left < DAY) return 'expiring';
  }
  return 'active';
}

/** The public URL. In the mock the token is kept on the share; the real API shows it only once. */
export function shareUrl(s: Share): string {
  return `${location.origin}/s/${s.token ?? s.tokenPrefix}`;
}

/** `in 6 d`, `in 5 h`, `3 d ago`, `Never`. */
export function expiryLabel(iso: string | undefined, now = Date.now()): string {
  if (!iso) return 'Never';
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const min = Math.max(1, Math.round(abs / 60_000));
  let text: string;
  if (min < 60) text = `${min} min`;
  else if (abs < DAY) text = `${Math.round(min / 60)} h`;
  else text = `${Math.round(abs / DAY)} d`;
  return diff > 0 ? `in ${text}` : `${text} ago`;
}

/** `7d` for the CLI, or an ISO date for a custom expiry. */
export function cliExpiry(expiresAt: string | undefined, now = Date.now()): string | undefined {
  if (!expiresAt) return undefined;
  const days = Math.round((new Date(expiresAt).getTime() - now) / DAY);
  if (days >= 1) return `${days}d`;
  return `${Math.max(1, Math.round((new Date(expiresAt).getTime() - now) / HOUR))}h`;
}

export function cliShare(item: Item, perm: SharePermission, expires?: string, label?: string): string {
  const parts = ['folio share', quote(store.pathOf(item)), `--perm ${perm}`];
  if (expires) parts.push(`--expires ${expires}`);
  if (label) parts.push(`--label ${quote(label)}`);
  return parts.join(' ');
}

function quote(s: string): string {
  return /^[\w./@:+-]+$/.test(s) ? s : `'${s.replaceAll("'", `'\\''`)}'`;
}

export function targetOf(s: Share): Item | undefined {
  return store.item(s.targetId);
}

/** The guest display name, remembered per browser. */
const NAME_KEY = 'folio.guestName';
export const guestName = {
  get: () => (typeof localStorage === 'undefined' ? '' : (localStorage.getItem(NAME_KEY) ?? '')),
  set: (v: string) => localStorage.setItem(NAME_KEY, v),
};
