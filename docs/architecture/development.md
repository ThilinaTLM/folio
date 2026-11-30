# Development, build and deploy

Toolchain, CI and the deploy pipeline. Everyday commands are in the root `README.md` and `AGENTS.md`. One-time cloud
setup and secrets are in the [deploy guide](../deploy.md).

## Rules

- **MUST: Wrangler is the only infrastructure tool.** One `server/wrangler.jsonc` drives `wrangler dev` (Miniflare:
  local D1 and R2) and `wrangler deploy`. There is no Terraform and no second config. _Why:_ bindings cannot drift
  between dev and prod.
- **MUST: deploy order is build → migrate → deploy** (CI `deploy` job, and `pnpm deploy`). _Why:_ the Worker's assets
  directory is `web/dist`, and the new Worker may need the new schema. That is also why migrations must be additive
  ([data.md](data.md)).
- **MUST: secrets are never committed.** Use `wrangler secret put` in production; locally they live in
  `server/.dev.vars` (gitignored; `server/.dev.vars.example` lists the names). `database_id` in `wrangler.jsonc` is
  not a secret.
- **The contract is `shared/`** (`@folio/shared`): kinds, limits, name and path rules, IDs, error codes and Zod
  schemas for every request and response. Server and web depend only on it, never on each other.
- **ui-sdk is in beta and pinned to an exact version** in `web/package.json`; the thin wrappers in
  `web/src/lib/components` keep a breaking change in one place.
- **Toolchain:** Node from `.nvmrc`, pnpm from `packageManager`; Rust stable for `cli/` only.

## Design

- **CI** (`.github/workflows/ci.yml`): `lint`, `check`, `build`, `test` on every push and PR, across `shared`,
  `server` and `web`, plus a `cli` job (Rust: `cargo fmt --check`, `clippy -D warnings`, `test`, `build --release`). On `main`, once these pass, it deploys with a scoped `CLOUDFLARE_API_TOKEN`.
- **CLI releases** (`.github/workflows/cli-release.yml`): a `cli-v<semver>` tag builds the Rust binaries (static musl on
  Linux) on a native runner per platform and publishes a GitHub release with `SHA256SUMS`. The CLI version comes from the tag, and
  deploying the Worker is independent of it ([cli.md](cli.md)).
- **Tests:** `shared` and `web` use plain Vitest (`web` covers the client cache, graph layout, CSP helpers and semantic-only tokens). `server`
  runs Vitest inside a real local workerd with D1 and R2 (`@cloudflare/vitest-pool-workers`): `server/test/setup.ts`
  applies the migrations, and `server/vitest.config.ts` sets small size limits and test secrets. There are no
  end-to-end browser tests; UI states are checked on `/design/screens`.
- **Build:** `web` builds a static SPA (`adapter-static`, fallback `index.html`) into `web/dist`, and
  `web/scripts/csp-nonce.mjs` leaves a placeholder that the Worker replaces with a per-response nonce. The server's
  `build` is a dry-run bundle.
- **Generated assets:** `pnpm --filter web assets` (also `predev`/`prebuild`) downloads the pinned draw.io release
  into `web/static/drawio/` and copies the Excalidraw fonts into `web/static/excalidraw-assets/`. Both are gitignored.
  PDF.js's fonts, character maps and JS decoders are served at `/_app/pdfjs/` by the `folio:pdfjs-assets` plugin in
  `web/vite.config.ts` (middleware in dev, emitted in the build); nothing to copy by hand.
  The draw.io webapp is several thousand files, within the Workers static asset limits; unused folders are pruned
  before the build.
- **Local dev:** `pnpm dev` applies local migrations, then runs the Worker (8787) and Vite (5173). Local D1 and R2
  state lives in `server/.wrangler/state/`.

## Gotchas

- A failed draw.io download only warns (exit 0) and disables the draw.io editor; `FOLIO_SKIP_DRAWIO=1` skips it.
- `APP_ORIGIN` must be the origin people actually browse, because CSRF, invite URLs and the `Secure` cookie flag
  derive from it. To test the Worker-served build on 8787, change it in `.dev.vars` and restart Wrangler.
- `wrangler dev` rewrites `Host`, hence `DEV_SKIP_HOST_CHECK=true` in `.dev.vars` only ([security.md](security.md)).

## Change risk

| Area                             | Risk   | Why                                   | Required care                                         |
| -------------------------------- | ------ | ------------------------------------- | ----------------------------------------------------- |
| `wrangler.jsonc` bindings, routes | High   | production outage, wrong domain       | review against the deploy guide; one config for dev and prod |
| CI deploy job order              | High   | Worker live against an old schema     | keep build → migrate → deploy                         |
| `shared/` schemas                | Medium | server and web break together         | `pnpm check` and `pnpm test` across all packages      |
| ui-sdk upgrades                  | Medium | beta API changes                      | upgrade both packages together; check `/design/components` |
