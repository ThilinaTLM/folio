import { z } from 'zod';

export const MAX_NAME_LENGTH = 255;

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/** Why a name is invalid, or null if it is fine. Expects an already trimmed name. */
export function nameProblem(name: string): string | null {
  if (name !== name.trim()) return 'Name cannot start or end with whitespace';
  if (!name) return 'Name is required';
  if (name.includes('/')) return 'Names cannot contain slashes';
  if (name === '.' || name === '..') return `"${name}" is not a valid name`;
  if (CONTROL.test(name)) return 'Names cannot contain control characters';
  if (name.length > MAX_NAME_LENGTH) return 'Name is too long';
  return null;
}

export function isValidName(name: string): boolean {
  return nameProblem(name) === null;
}

/** Trims input; validate the result with `nameProblem`. */
export function normalizeName(name: string): string {
  return name.trim();
}

/** Zod schema: trims, then validates (so the parsed value is always a valid name). */
export const NameSchema = z
  .string()
  .trim()
  .superRefine((s, ctx) => {
    const p = nameProblem(s);
    if (p) ctx.addIssue({ code: 'custom', message: p });
  });

/** `report.final.md` → { stem: 'report.final', ext: '.md' }; `.env` → { stem: '.env', ext: '' }. */
export function splitName(name: string): { stem: string; ext: string } {
  const m = /^(.*?)(\.[^.]+)$/.exec(name);
  return m && m[1] ? { stem: m[1], ext: m[2]! } : { stem: name, ext: '' };
}

/** `name`, or `stem copy.ext`, `stem copy 2.ext`, … until not in `existing` (case-sensitive). */
export function uniqueName(existing: Iterable<string>, name: string, suffix = 'copy'): string {
  const taken = existing instanceof Set ? (existing as Set<string>) : new Set(existing);
  if (!taken.has(name)) return name;
  const { stem, ext } = splitName(name);
  for (let n = 1; ; n++) {
    const candidate = `${stem} ${suffix}${n > 1 ? ' ' + n : ''}${ext}`;
    if (!taken.has(candidate)) return candidate;
  }
}
