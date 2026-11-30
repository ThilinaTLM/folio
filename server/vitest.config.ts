import fs from 'node:fs';
import path from 'node:path';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-pool-workers';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  // wrangler wants the assets directory to exist (a fresh clone has not built the web app yet)
  fs.mkdirSync(path.join(import.meta.dirname, '../web/dist'), { recursive: true });
  const migrations = await readD1Migrations(path.join(import.meta.dirname, 'migrations'));
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            APP_ORIGIN: 'http://localhost:5173',
            DEV_SKIP_HOST_CHECK: 'false',
            USERCONTENT_ORIGIN: 'http://127.0.0.1:8787',
            SESSION_SECRET: 'test-session-secret',
            RAW_URL_SECRET: 'test-raw-secret',
            SHARE_TOKEN_KEY: 'test-share-token-key',
            BOOTSTRAP_ADMIN_EMAIL: 'admin@folio.local',
            BOOTSTRAP_ADMIN_PASSWORD: 'folio-dev-password',
            // small limits so the size tests stay fast
            MAX_FILE_BYTES: 100_000,
            MAX_BUNDLE_BYTES: 300_000,
            MAX_ZIP_UPLOAD_BYTES: 200_000,
          },
        },
      }),
    ],
    test: { setupFiles: ['./test/setup.ts'], include: ['test/**/*.test.ts'] },
  };
});
