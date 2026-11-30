# Deploying Folio

Wrangler owns local dev, migrations and deploys ([architecture/development.md](architecture/development.md)). Everything
is configured in `server/wrangler.jsonc`.

## One-time setup

You need a Cloudflare account with the `tlmtech.dev` zone, and `pnpm install` run once. All commands run from `server/`
(or prefix with `pnpm --filter server exec`).

1. **Sign in:** `pnpm exec wrangler login` (or export `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`).
2. **D1:** `pnpm exec wrangler d1 create folio`, then paste the returned `database_id` over the placeholder in
   `server/wrangler.jsonc` (it is not a secret; commit it).
3. **R2:** `pnpm exec wrangler r2 bucket create folio`.
4. **Secrets** (never committed; each command prompts for the value):

   ```sh
   pnpm exec wrangler secret put SESSION_SECRET            # openssl rand -base64 48
   pnpm exec wrangler secret put RAW_URL_SECRET            # a different random value
   pnpm exec wrangler secret put SHARE_TOKEN_KEY           # another random value (lets owners copy links again)
   pnpm exec wrangler secret put BOOTSTRAP_ADMIN_EMAIL
   pnpm exec wrangler secret put BOOTSTRAP_ADMIN_PASSWORD
   ```

   The first login with the bootstrap credentials creates the admin while the `users` table is empty. After that the
   two bootstrap secrets are inert; delete them with `wrangler secret delete` if you like. Rotating `SESSION_SECRET`
   signs everyone out; rotating `RAW_URL_SECRET` only invalidates open raw links (they last 10 to 15 minutes). Rotating or
   deleting `SHARE_TOKEN_KEY` keeps every share link working; only copying existing links again stops (owners can
   replace them).

5. **DNS / custom domains:** `wrangler.jsonc` declares `folio.tlmtech.dev` and `folio-usercontent.tlmtech.dev` as
   `custom_domain` routes, so the first `wrangler deploy` creates the DNS records and certificates in the zone. Both
   hostnames point at the same Worker; the Worker serves `/raw/*` only on the user-content host and refuses it on the app
   host (and refuses everything else that reaches it on the user-content host). Static assets that skip the Worker
   (`/_app/*`, `/excalidraw-assets/*`, `/favicon.svg`, `/drawio/*`) answer on both hosts; that is harmless, since the
   user-content host has no cookies and the app trusts `postMessage` only from its own origin. Do not put the app behind a proxy that rewrites
   `Host`.
6. **CI secrets:** in the GitHub repo add `CLOUDFLARE_API_TOKEN` (permissions: Workers Scripts edit, D1 edit, R2 edit,
   Workers Routes / Zone read for `tlmtech.dev`) and `CLOUDFLARE_ACCOUNT_ID`, under an environment named `production`.
7. **First deploy:** `pnpm deploy` from the repo root (build, `d1 migrations apply --remote`, `wrangler deploy`), or push
   to `main`.

Vars (`APP_ORIGIN`, `USERCONTENT_ORIGIN`, the size limits) live in `wrangler.jsonc`; changing one is a config change
and a deploy. The Workers rate-limiting binding (`RATE_LIMITER`, 20 requests per 60 s: per client IP for login and
invites, per user for password change) is declared there too; `namespace_id` only has to be unique in the account.

## Local development

```sh
pnpm install
cp server/.dev.vars.example server/.dev.vars   # once; the example already holds working dev values
pnpm dev
```

`pnpm dev` applies the local migrations, then starts `wrangler dev` (<http://localhost:8787>) and Vite
(<http://localhost:5173>) together. Vite proxies `/api` and `/raw` to the Worker. Open the app on 5173 and sign in with
`admin@folio.local` / `folio-dev-password` (created on the first login attempt). Optionally run `pnpm seed` in another terminal while it runs to fill the account
with sample files (idempotent; `FOLIO_URL`, `FOLIO_EMAIL`, `FOLIO_PASSWORD` override the defaults).

- Local D1 and R2 live in `server/.wrangler/state/` (gitignored). Delete the directory to start from scratch.
- **`APP_ORIGIN` must be the origin people actually browse.** Invite accept URLs (`<APP_ORIGIN>/invite/<token>`), the
  CSRF `Origin` check and the `Secure` cookie flag all derive from it. With `pnpm dev` that is Vite
  (`http://localhost:5173`). To test the built SPA served by the Worker itself, open `http://localhost:8787` and set
  `APP_ORIGIN=http://localhost:8787` in `server/.dev.vars` (leave `USERCONTENT_ORIGIN=http://127.0.0.1:8787`, which must
  stay a different origin), then restart `wrangler dev`. Switch it back for normal dev. In production it is
  `https://folio.tlmtech.dev`.
- `server/.dev.vars` overrides `vars` in `wrangler.jsonc`: `APP_ORIGIN=http://localhost:5173`,
  `USERCONTENT_ORIGIN=http://127.0.0.1:8787` (a different origin from the app, as in production).
- `DEV_SKIP_HOST_CHECK=true` (dev only) turns off the user-content host check, because `wrangler dev` rewrites `Host` to
  the first configured route, so the two origins cannot be told apart locally. Signatures are still checked. Never set it
  in production.
- Restart `wrangler dev` after editing `.dev.vars`.
- Without a built SPA (`web/dist`) the Worker still serves the API; build it with `pnpm --filter web build`.
- Schema changes: edit `server/src/db/schema.ts`, run `pnpm db:generate`, commit the new file in `server/migrations/`,
  then `pnpm migrate:local`. Migrations must stay additive so the old Worker keeps working between migrate and deploy.

| Command | What it does |
|---|---|
| `pnpm dev` | local migrate, then Worker and web dev server together |
| `pnpm seed` | fill a running local Worker with sample content |
| `pnpm build` | build the SPA, then a dry-run bundle of the Worker (`wrangler deploy --dry-run`) |
| `pnpm test` | shared unit tests and the server tests (Vitest in a real local workerd, with D1 and R2) |
| `pnpm check` | type checks (`shared`, `server`, `web`) |
| `pnpm lint` | Prettier and web lint |
| `pnpm migrate:local` / `pnpm migrate:remote` | `wrangler d1 migrations apply folio --local` / `--remote` |
| `pnpm deploy` | build, migrate `--remote`, `wrangler deploy` |

The cron (`0 4 * * *`) is not fired locally. Trigger it by hand with `curl "http://localhost:8787/cdn-cgi/local/scheduled"`, or see `server/test/cron.test.ts`.

## CI flow

`.github/workflows/ci.yml`:

1. **verify** (every push and pull request): install, `pnpm lint`, `pnpm check`, `pnpm build`, `pnpm test`. The SPA is
   built before the tests because the Worker's assets directory is `web/dist`.
2. **deploy** (only a push to `main`, after *verify*): build the SPA, `wrangler d1 migrations apply folio --remote`, then
   `wrangler deploy`, using `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The order is build, migrate, deploy.

## Security headers and CSP

- **App documents** (every HTML response from `ASSETS`, including SPA fallbacks and `/s/*`): the Worker runs first for
  these, replaces `__FOLIO_CSP_NONCE__` with a fresh nonce (script and style nonce attributes and
  `<meta property="csp-nonce">`), and sends
  `default-src 'self'; script-src 'self' 'nonce-…'; style-src 'self' 'nonce-…'; img-src 'self' data: blob: <USERCONTENT_ORIGIN>;
  media-src 'self' blob: <USERCONTENT_ORIGIN>; frame-src <USERCONTENT_ORIGIN> 'self'; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none';
  frame-ancestors 'none'`, plus `nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` (`no-referrer` on
  `/s/*` and `/api/public/*`). `run_worker_first` is `/*` minus `/_app/*`, `/excalidraw-assets/*`, `/favicon.svg` and `/drawio/*`,
  so hashed build output, fonts and draw.io are served by the assets layer without a Worker invocation (static asset
  requests are free; Worker requests are billed). Headers for those come from `web/static/_headers`:
  `/_app/immutable/*` is `public, max-age=31536000, immutable`.
- **draw.io (`/drawio/*`)** is a self-hosted third-party webapp that needs inline scripts and `eval`, so it gets its own
  CSP (`DRAWIO_CSP` in `shared/src/api.ts`): `script-src 'self' 'unsafe-inline' 'unsafe-eval'`,
  `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob:`, `connect-src 'self'`, `font-src 'self' data:`,
  `worker-src 'self' blob:`, `object-src 'none'`, `frame-ancestors 'self'` (only the app, same origin, may frame it).
  No nonce is injected there. It is sent by the assets layer from `web/static/_headers`, because one draw.io open loads
  dozens of files and a Worker route cost one billed invocation each; `web/src/lib/app/static-headers.test.ts` checks
  that the file matches `DRAWIO_CSP`, and the Worker's shell applies the same CSP if a `/drawio/*` request reaches it.
- **Raw user content** (`/raw/t/<signed>/…` on the user-content host): no cookies, `nosniff`, HTML/SVG/XML with
  `Content-Security-Policy: sandbox allow-scripts allow-forms allow-popups allow-modals`, generic files as attachments.
