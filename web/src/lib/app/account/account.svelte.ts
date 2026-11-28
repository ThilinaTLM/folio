/** Helpers for the account and admin screens. The calls themselves are in `#lib/store/endpoints.ts`. */
export const origin = () =>
  typeof location === 'undefined' ? 'https://folio.example.com' : location.origin;

export type InviteState = 'pending' | 'accepted' | 'expired';
export function inviteState(i: { acceptedAt?: string; expiresAt: string }): InviteState {
  if (i.acceptedAt) return 'accepted';
  return new Date(i.expiresAt).getTime() < Date.now() ? 'expired' : 'pending';
}
