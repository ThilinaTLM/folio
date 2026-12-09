/** Share link helpers shared by the dialog, the /shared page and the public view. */
import { store, type Item, type Share, type SharePermission } from '#lib/store/index.ts';

export const HOUR = 3600_000;
export const DAY = 24 * HOUR;

export type ShareStatus = 'active' | 'expiring' | 'expired' | 'revoked';

export const permissions: { value: SharePermission; label: string; hint: string }[] = [
  { value: 'view', label: 'View', hint: 'Can read' },
  { value: 'edit', label: 'Edit', hint: 'Can read and edit' },
];

export const permissionTone = { view: 'neutral', edit: 'accent' } as const;

export function shareStatus(s: Share, now = Date.now()): ShareStatus {
  if (s.revokedAt) return 'revoked';
  if (s.expiresAt) {
    const left = new Date(s.expiresAt).getTime() - now;
    if (left <= 0) return 'expired';
    if (left < DAY) return 'expiring';
  }
  return 'active';
}

/** The public URL of a token. The API shows a token only once, when the link is created. */
export function shareUrl(token: string): string {
  return `${location.origin}/s/${token}`;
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

export function targetOf(s: Share): Item | undefined {
  return store.item(s.targetId);
}

/** Breadcrumbs inside a shared folder: the shared folder, then the folders below it down to `trail`'s last. */
export function shareCrumbs(
  token: string,
  root: { name: string },
  trail: readonly { name: string }[],
): { label: string; href: string }[] {
  return [
    { label: root.name, href: `/s/${token}` },
    ...trail.map((f, i) => ({
      label: f.name,
      href: `/s/${token}/${trail
        .slice(0, i + 1)
        .map((x) => encodeURIComponent(x.name))
        .join('/')}`,
    })),
  ];
}
