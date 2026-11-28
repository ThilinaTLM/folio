import { z } from 'zod';

export const MiB = 1024 * 1024;
export const MAX_FILE_BYTES = 25 * MiB;
export const MAX_BUNDLE_BYTES = 100 * MiB;
export const MAX_ZIP_UPLOAD_BYTES = 20 * MiB;

/** Size limits as sent in `GET /api/me` (snake_case wire format). */
export const LimitsSchema = z.object({
  max_file_bytes: z.number().int().positive(),
  max_bundle_bytes: z.number().int().positive(),
  max_zip_upload_bytes: z.number().int().positive(),
});
export type Limits = z.infer<typeof LimitsSchema>;

export const DEFAULT_LIMITS: Limits = {
  max_file_bytes: MAX_FILE_BYTES,
  max_bundle_bytes: MAX_BUNDLE_BYTES,
  max_zip_upload_bytes: MAX_ZIP_UPLOAD_BYTES,
};

/** Build limits from Worker vars (strings or numbers), falling back to the defaults. */
export function limitsFromEnv(env: {
  MAX_FILE_BYTES?: string | number;
  MAX_BUNDLE_BYTES?: string | number;
  MAX_ZIP_UPLOAD_BYTES?: string | number;
}): Limits {
  const num = (v: string | number | undefined, d: number) => {
    const n = typeof v === 'string' ? Number(v) : v;
    return n !== undefined && Number.isFinite(n) && n > 0 ? Math.floor(n) : d;
  };
  return {
    max_file_bytes: num(env.MAX_FILE_BYTES, MAX_FILE_BYTES),
    max_bundle_bytes: num(env.MAX_BUNDLE_BYTES, MAX_BUNDLE_BYTES),
    max_zip_upload_bytes: num(env.MAX_ZIP_UPLOAD_BYTES, MAX_ZIP_UPLOAD_BYTES),
  };
}
