import { z } from 'zod';

/** Id prefixes: folders, files, shares, users, invites, trash batches, API tokens. */
export const ID_PREFIXES = ['d', 'f', 's', 'u', 'i', 't', 'k'] as const;
export type IdPrefix = (typeof ID_PREFIXES)[number];
export type Id<P extends IdPrefix = IdPrefix> = `${P}_${string}`;

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32

let lastTime = -1;
let lastRandom: number[] = [];

function randomBytes(n: number): Uint8Array {
  return (
    globalThis as unknown as { crypto: { getRandomValues(a: Uint8Array): Uint8Array } }
  ).crypto.getRandomValues(new Uint8Array(n));
}

/** 26-char ULID (uppercase Crockford base32). Monotonic within the same millisecond. */
export function ulid(now: number = Date.now()): string {
  let time = now;
  let t = '';
  for (let i = 0; i < 10; i++) {
    t = ALPHABET[time % 32]! + t;
    time = Math.floor(time / 32);
  }
  let rand: number[];
  if (now <= lastTime && lastRandom.length) {
    rand = lastRandom.slice();
    let i = 15;
    while (i >= 0) {
      if (rand[i]! < 31) {
        rand[i]!++;
        break;
      }
      rand[i] = 0;
      i--;
    }
  } else {
    rand = Array.from(randomBytes(16), (b) => b & 31);
  }
  lastTime = Math.max(now, lastTime);
  lastRandom = rand;
  return t + rand.map((r) => ALPHABET[r]).join('');
}

export function newId<P extends IdPrefix>(prefix: P, now?: number): Id<P> {
  return `${prefix}_${ulid(now)}`;
}

const ID_BODY = '[0-9A-HJKMNP-TV-Z]{26}';
const patterns = Object.fromEntries(
  ID_PREFIXES.map((p) => [p, new RegExp(`^${p}_${ID_BODY}$`)]),
) as Record<IdPrefix, RegExp>;

export function isId<P extends IdPrefix>(prefix: P, s: unknown): s is Id<P> {
  return typeof s === 'string' && patterns[prefix].test(s);
}

/** The prefix of a well-formed id, or null. */
export function idPrefix(s: string): IdPrefix | null {
  return ID_PREFIXES.find((p) => isId(p, s)) ?? null;
}

const idSchema = <P extends IdPrefix>(prefix: P) =>
  z.string().refine((s): s is Id<P> => isId(prefix, s), {
    message: `Expected an id starting with ${prefix}_`,
  }) as unknown as z.ZodType<Id<P>>;

export const FolderIdSchema = idSchema('d');
export const FileIdSchema = idSchema('f');
export const ShareIdSchema = idSchema('s');
export const UserIdSchema = idSchema('u');
export const InviteIdSchema = idSchema('i');
export const TrashBatchIdSchema = idSchema('t');
export const ApiTokenIdSchema = idSchema('k');

export type FolderId = Id<'d'>;
export type FileId = Id<'f'>;
export type ShareId = Id<'s'>;
export type UserId = Id<'u'>;
export type InviteId = Id<'i'>;
export type TrashBatchId = Id<'t'>;
export type ApiTokenId = Id<'k'>;
