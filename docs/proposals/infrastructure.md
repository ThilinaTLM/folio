# Infrastructure and deployment (Terraform)

Part of the [Folio proposals](README.md). Layout: [architecture.md](architecture.md).

Terraform owns all cloud resources and deployments. Wrangler is used only as a local dev runtime (Miniflare) and is never used to deploy.

| Concern | Terraform resource / approach |
|---|---|
| R2 bucket | `cloudflare_r2_bucket` |
| D1 database | `cloudflare_d1_database` |
| Worker code + SPA assets | `cloudflare_workers_script` with `content_file` (esbuild bundle), `content_sha256 = filesha256(…)`, `main_module`, `assets = { directory = "../web/build", config = { not_found_handling = "single-page-application", run_worker_first = ["/api/*", "/raw/*", "/s/*"] } }`, `compatibility_date`/`compatibility_flags` |
| Bindings | `bindings = [{ type = "d1" … }, { type = "r2_bucket" … }, { type = "assets" … }, { type = "plain_text" … }, { type = "secret_text" … }, rate limit]` |
| Custom domains | `cloudflare_workers_custom_domain` for the app (e.g. `folio.tlmtech.dev`) and for user content (e.g. `folio-usercontent.tlmtech.dev`) |
| Purge cron | `cloudflare_workers_cron_trigger` (`0 4 * * *`): trash purge, revision retention, orphaned blob cleanup |
| Remote state | R2 bucket as an S3-compatible backend (encrypted). This is needed because `secret_text` values end up in state |

## Caveats and how we handle them

1. **Terraform does not bundle.** `pnpm build` (esbuild for `server/`, SvelteKit/Vite for `web/`) runs before `terraform apply`. `content_sha256` and the asset hashes trigger a redeploy only when the output has changed.
2. **Terraform does not run D1 migrations.** Drizzle generates SQL into `server/migrations/`. Two options:
   - A small script, `pnpm db:migrate:remote`, applies pending files through the D1 HTTP API (`POST /accounts/:id/d1/database/:db/query`) and records them in a `_migrations` table.
   - Or use `wrangler d1 migrations apply --remote` for migrations only. It does not deploy anything, so it causes no drift with Terraform. This avoids maintaining a custom runner and is the preferred option unless it proves awkward in CI.

   The CI order is **build → migrate → apply**. Migrations must be additive, so the old Worker keeps working during that gap.
3. **Secrets** (`SESSION_SECRET`, URL-signing key, bootstrap admin credentials) are Terraform variables from `TF_VAR_*` or CI secrets, bound as `secret_text`. They are never committed. Mixing in `wrangler secret put` would cause drift, so we don't use it.
4. **Local dev** still uses `wrangler dev` (Miniflare provides local D1 and R2). There is a dev-only `server/wrangler.dev.toml` with the same bindings. It is not used for deployment, and a CI check keeps its binding names identical to the Terraform config.
5. The draw.io webapp adds several thousand static files. This is within the Workers static asset limits (20k files on the paid plan, 25 MiB per file), but asset upload time grows with it. We prune unused draw.io folders in `web/scripts/fetch-drawio-assets.mjs` before the build.

## Deploy flow

```mermaid
flowchart LR
  A[pnpm build<br/>esbuild worker + SvelteKit SPA] --> B[migrate<br/>wrangler d1 migrations apply --remote<br/>or D1 HTTP API script]
  B --> C[terraform apply<br/>infra/]
  C --> D[Worker + assets live on<br/>custom domains]
```
