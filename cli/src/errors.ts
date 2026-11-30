import { SHARE_TOKEN_PREFIX, API_TOKEN_PREFIX } from '@folio/shared';

/** Process exit codes (docs/architecture/cli.md). */
export const EXIT = { ok: 0, usage: 1, notFound: 2, auth: 3, conflict: 4, server: 5 } as const;
export type ExitCode = (typeof EXIT)[keyof typeof EXIT];

export class CliError extends Error {
  readonly exit: ExitCode;
  /** The server's error code (`name_conflict`, …) or a client-side one (`usage`, `network`, …). */
  readonly code: string;
  readonly details?: Record<string, unknown>;
  constructor(exit: ExitCode, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'CliError';
    this.exit = exit;
    this.code = code;
    if (details) this.details = details;
  }
}

export const usage = (message: string) => new CliError(EXIT.usage, 'usage', message);
export const notFound = (message: string) => new CliError(EXIT.notFound, 'not_found', message);
export const conflict = (code: string, message: string) =>
  new CliError(EXIT.conflict, code, message);
export const authError = (message: string) => new CliError(EXIT.auth, 'unauthorized', message);

/** Exit code for a server error code, falling back to the HTTP status for codes this CLI doesn't know. */
export function exitForError(code: string | undefined, status: number): ExitCode {
  switch (code) {
    case 'unauthorized':
    case 'invalid_credentials':
    case 'forbidden':
    case 'csrf':
      return EXIT.auth;
    case 'not_found':
      return EXIT.notFound;
    case 'bad_request':
    case 'invalid_name':
    case 'kind_mismatch':
    case 'name_conflict':
    case 'id_conflict':
    case 'cycle':
    case 'last_admin':
    case 'missing_assets':
    case 'file_too_large':
    case 'bundle_too_large':
      return EXIT.conflict;
    case 'rate_limited':
    case 'internal':
      return EXIT.server;
  }
  if (status === 401 || status === 403) return EXIT.auth;
  if (status === 404) return EXIT.notFound;
  if (status >= 400 && status < 500 && status !== 429) return EXIT.conflict;
  return EXIT.server;
}

const SHARE_TOKEN_RE = new RegExp(`${SHARE_TOKEN_PREFIX}[A-Za-z0-9_-]{5,}`, 'g');
const API_TOKEN_RE = new RegExp(`${API_TOKEN_PREFIX}[A-Za-z0-9_-]{5,}`, 'g');

/** Show only the `fols_xxxx…` prefix of any share token in `text`; API tokens too. */
export function redactTokens(text: string, extra: string[] = []): string {
  let out = text;
  for (const t of extra) if (t.length > 8) out = out.split(t).join(shareTokenPrefix(t));
  return out
    .replace(SHARE_TOKEN_RE, (m) => shareTokenPrefix(m))
    .replace(API_TOKEN_RE, (m) => m.slice(0, API_TOKEN_PREFIX.length + 4) + '…');
}

/** `fols_abcd…` for display. */
export function shareTokenPrefix(token: string): string {
  return token.slice(0, SHARE_TOKEN_PREFIX.length + 4) + '…';
}
