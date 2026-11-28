# Infrastructure and deployment (Wrangler)

Part of the [Folio proposals](README.md). Layout: [architecture.md](architecture.md).

Wrangler owns local dev, deployment, migrations and secrets. There is one config, `server/wrangler.jsonc`, used by both
`wrangler dev` (Miniflare: local D1 and R2) and `wrangler deploy`. There is no Terraform and no second config to keep in
sync.

| Concern | `server/wrangler.jsonc` / command |
|---|---|
| Worker code | `main: "src/index.ts"`; Wrangler bundles it (esbuild) on `dev` and `deploy`. `compatibility_date` / `compatibility_flags` |
| SPA assets | `assets: { directory: "../web/build", binding: "ASSETS", not_found_handling: "single-page-application", run_worker_first: ["/api/*", "/raw/*", "/s/*"] }` |
| D1 database | `d1_databases: [{ binding: "DB", database_name: "folio", database_id: "…", migrations_dir: "migrations" }]`. Created once with `wrangler d1 create folio` |
| R2 bucket | `r2_buckets: [{ binding: "BUCKET", bucket_name: "folio" }]`. Created once with `wrangler r2 bucket create folio` |
| Plain config | `vars: { … }` |
| Size limits | `vars: { MAX_FILE_BYTES: 26214400, MAX_BUNDLE_BYTES: 104857600, MAX_ZIP_UPLOAD_BYTES: 20971520 }` (25 MiB, 100 MiB, 20 MiB). Enforcement: [security.md](security.md#limits) |
| Rate limit | `ratelimits: [{ name: "…", namespace_id: "…", simple: { limit: …, period: 60 } }]` |
| Custom domains | `routes: [{ pattern: "folio.tlmtech.dev", custom_domain: true }, { pattern: "folio-usercontent.tlmtech.dev", custom_domain: true }]`. D1 and R2 are Folio's own, not shared with Inkwell |
| Purge cron | `triggers: { crons: ["0 4 * * *"] }`: trash purge, orphaned blob cleanup |
| Secrets | `wrangler secret put` (prod); `server/.dev.vars` (local, gitignored) |

## Notes

1. **One-time setup.** `wrangler d1 create` and `wrangler r2 bucket create` run once by hand; the returned
   `database_id` is committed in `wrangler.jsonc` (it is not a secret). Everything after that is `wrangler deploy`.
2. **D1 migrations.** Drizzle generates SQL into `server/migrations/`. Locally, `wrangler d1 migrations apply folio
   --local`; in CI, `--remote` before deploy. The CI order is **build → migrate → deploy**. Migrations must be additive,
   so the old Worker keeps working during that gap.
3. **Secrets** (`SESSION_SECRET`, URL-signing key, bootstrap admin credentials) are set with `wrangler secret put` and
   are never committed. Locally they come from `server/.dev.vars` (a committed `.dev.vars.example` lists the names).
4. **Local dev** is `wrangler dev` with the same config, so bindings cannot drift between dev and prod. Local D1 and R2
   state lives in `server/.wrangler/` (gitignored).
5. **Deploy auth.** CI uses a scoped `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
6. The draw.io webapp adds several thousand static files. This is within the Workers static asset limits (20k files on
   the paid plan, 25 MiB per file); Wrangler uploads only changed files. We prune unused draw.io folders in
   `web/scripts/fetch-drawio-assets.mjs` before the build.

## Deploy flow

```mermaid
flowchart LR
  A[pnpm build<br/>SvelteKit SPA] --> B[migrate<br/>wrangler d1 migrations apply --remote]
  B --> C[wrangler deploy<br/>bundles worker, uploads assets]
  C --> D[Worker + assets live on<br/>custom domains]
```
