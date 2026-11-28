import type { Limits } from '@folio/shared';
import type { Db } from './lib/db.ts';
import type { UserRow } from './db/schema.ts';

export interface Bindings {
  DB: D1Database;
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  /** Optional: absent in some local setups (then rate limiting is a no-op). */
  RATE_LIMITER?: { limit(opts: { key: string }): Promise<{ success: boolean }> };
  APP_ORIGIN: string;
  USERCONTENT_ORIGIN: string;
  SESSION_SECRET: string;
  RAW_URL_SECRET: string;
  /** Local dev only (`.dev.vars`): see routes/raw.ts. */
  DEV_SKIP_HOST_CHECK?: string;
  BOOTSTRAP_ADMIN_EMAIL?: string;
  BOOTSTRAP_ADMIN_PASSWORD?: string;
  MAX_FILE_BYTES?: string | number;
  MAX_BUNDLE_BYTES?: string | number;
  MAX_ZIP_UPLOAD_BYTES?: string | number;
}

export interface Variables {
  db: Db;
  limits: Limits;
  user: UserRow;
}

export type AppEnv = { Bindings: Bindings; Variables: Variables };
