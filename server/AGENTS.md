# server: agent notes

- To change the schema, edit `server/src/db/schema.ts`, run `pnpm db:generate`, and commit the new SQL in `server/migrations/` together with `migrations/meta/`. Keep migrations additive, because the old Worker serves traffic while CI migrates.
- Route every write that changes what `GET /api/tree` returns through `commit`/`bumpRev` in `server/src/lib/tree.ts`, so `tree_rev` bumps in the same D1 batch.
- Tests run inside workerd with real local D1 and R2. `server/test/setup.ts` applies the migrations, and `server/vitest.config.ts` sets test secrets and small size limits, so size tests use those, not the production limits.
- Set `DEV_SKIP_HOST_CHECK` only in `server/.dev.vars`, never in `server/wrangler.jsonc`: it disables the user-content host check.
