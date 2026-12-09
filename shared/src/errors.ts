import { z } from 'zod';

/** Closed set of error codes and their HTTP status. */
export const ERROR_STATUS = {
  bad_request: 400,
  invalid_name: 400,
  kind_mismatch: 400,
  invite_invalid: 400,
  unauthorized: 401,
  invalid_credentials: 401,
  forbidden: 403,
  csrf: 403,
  not_found: 404,
  name_conflict: 409,
  id_conflict: 409,
  cycle: 409,
  last_admin: 409,
  builtin_folder: 409,
  missing_assets: 409,
  file_too_large: 413,
  bundle_too_large: 413,
  rate_limited: 429,
  internal: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;
export const ERROR_CODES = Object.keys(ERROR_STATUS) as [ErrorCode, ...ErrorCode[]];
export const ErrorCodeSchema = z.enum(ERROR_CODES);

export const ErrorEnvelopeSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;

export function statusOf(code: ErrorCode): number {
  return ERROR_STATUS[code];
}

export function errorEnvelope(
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>,
): ErrorEnvelope {
  return { error: details ? { code, message, details } : { code, message } };
}

/** Throwable carrying an error code; the server maps it to a response. */
export class FolioError extends Error {
  readonly code: ErrorCode;
  readonly details?: Record<string, unknown>;
  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'FolioError';
    this.code = code;
    if (details) this.details = details;
  }
  get status(): number {
    return ERROR_STATUS[this.code];
  }
  toEnvelope(): ErrorEnvelope {
    return errorEnvelope(this.code, this.message, this.details);
  }
}
