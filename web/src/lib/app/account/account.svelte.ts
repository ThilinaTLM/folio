/**
 * Mock account operations for tokens, invites and users. They mutate the store's raw arrays
 * (no store edits needed); a reload resets everything. Real ones would call the API in api.md.
 */
import { store } from '#lib/mock/index.ts';

const DAY = 86_400_000;
const iso = (offsetDays = 0) => new Date(Date.now() + offsetDays * DAY).toISOString();

function randomString(n: number) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export const host = () => (typeof location === 'undefined' ? 'folio.example.com' : location.host);
export const origin = () => (typeof location === 'undefined' ? 'https://folio.example.com' : location.origin);

/** `fol_ab12…` for lists. Seed data uses an older prefix style, normalised here. */
export const displayPrefix = (prefix: string) => `${prefix.replace(/^fo_live_/, 'fol_')}…`;

/** The ready-to-paste login command (cli.md). */
export const loginCommand = (token: string) =>
  `echo '${token}' | folio login --url ${origin()} --token-stdin`;

export const expiryPresets = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
  { value: 'never', label: 'No expiry' },
];

export function expiryIso(preset: string): string | undefined {
  return preset === 'never' ? undefined : iso(Number(preset));
}

/** Creates a token for the signed-in user. The full secret is returned once and never stored. */
export function createToken(name: string, preset: string) {
  const secret = `fol_${randomString(43)}`;
  const token = {
    id: `t_${randomString(6)}`,
    userId: store.me.id,
    name: name.trim(),
    prefix: secret.slice(0, 8),
    createdAt: iso(),
    expiresAt: expiryIso(preset),
  };
  store.apiTokens.unshift(token);
  return { token, secret };
}

export function revokeToken(id: string) {
  const i = store.apiTokens.findIndex((t) => t.id === id);
  if (i >= 0) store.apiTokens.splice(i, 1);
}

export function createInvite(email: string, note: string, preset: string) {
  const id = `i_${randomString(6)}`;
  const secret = randomString(32);
  store.invites.unshift({
    id,
    email: email.trim(),
    note: note.trim() || undefined,
    createdBy: store.me.id,
    expiresAt: iso(Number(preset)),
  });
  return { id, link: `${origin()}/invite/${secret}` };
}

export function revokeInvite(id: string) {
  const i = store.invites.findIndex((x) => x.id === id);
  if (i >= 0) store.invites.splice(i, 1);
}

export function setRole(userId: string, role: 'admin' | 'member') {
  const u = store.users.find((x) => x.id === userId);
  if (u) u.role = role;
}

export function removeUser(userId: string) {
  const i = store.users.findIndex((x) => x.id === userId);
  if (i >= 0) store.users.splice(i, 1);
}

export type InviteState = 'pending' | 'accepted' | 'expired';
export function inviteState(i: { acceptedAt?: string; expiresAt: string }): InviteState {
  if (i.acceptedAt) return 'accepted';
  return new Date(i.expiresAt).getTime() < Date.now() ? 'expired' : 'pending';
}
