# Security

Auth, sharing, user content and limits. Code: `server/src/index.ts` (CSRF, headers), `server/src/lib/session.ts`, `server/src/lib/apitoken.ts`,
`server/src/lib/sharetoken.ts`, `server/src/routes/tokens.ts`,
`server/src/lib/ratelimit.ts`, `server/src/routes/{auth,shares,public,raw,shell}.ts`, `server/src/services/rawurl.ts`.
Secrets and one-time setup: [deploy guide](../deploy.md).

## Rules

- **MUST: user content is never served from the app origin.** HTML, SVG and bundles are served only from
  `USERCONTENT_ORIGIN` under signed paths `/raw/t/<signed>/…`, with
  `Content-Security-Policy: sandbox allow-scripts allow-forms allow-popups allow-modals` and **no**
  `allow-same-origin`. The raw route reads and sets no cookies. _Why:_ uploaded pages run scripts; with an opaque
  origin on a separate host, even a sandbox escape cannot reach the session or `/api`.
- **MUST: raw URLs are capabilities, not cookie-authenticated.** The signature covers the file, content hash and
  expiry, signed with `RAW_URL_SECRET`. The expiry is 600 s (`RAW_URL_TTL_SECONDS`) rounded up to a 300 s step
  (`rawExpiry`), so a link lives 10 to 15 minutes and mints within one step return the same URL. Responses are
  `private, max-age=<seconds until expiry>, immutable`: the URL names the content hash, so the bytes never change, and
  reopening a file costs no request. The cost: a browser may show its cached copy after the file is trashed, until the
  link expires, which is no longer than the link itself was already valid. _Why:_ a sandboxed iframe has an opaque origin,
  so the browser does not send `SameSite=Lax` cookies when bundle subresources load. Relative links in a bundle work
  because the signature is part of the path prefix.
- **MUST: inline serving uses a safe list.** Everything else is `Content-Disposition: attachment`, every response
  sets `X-Content-Type-Options: nosniff`, and SVG is never inline on the app origin (it can carry script)
  (`isInlineSafeContentType` in `shared/src/kinds.ts`).
- **MUST: the app runs under a strict, nonce-only CSP** (`appCsp` in `server/src/routes/shell.ts`):
  `style-src`/`script-src` take a per-response nonce, `frame-ancestors 'none'`, and fonts and assets are same-origin.
  Libraries that style inline (KaTeX, Mermaid, CodeMirror, RevoGrid via `setNonce`) go through CSSOM or nonced `<style>` (`web/src/lib/app/csp.ts`,
  tested in `csp.test.ts`). _Why:_ rendered Markdown and HTML previews show untrusted content in the app.
- **MUST: PDFs render in the app with PDF.js, eval and scripting off; the CSP stays unchanged.** PDF.js (`pdfjs-dist`,
  pinned) parses the bytes loaded through `loadBlob` (same origin), in a module worker served from our own origin.
  PDF JavaScript is never run (no scripting manager), the annotation layer has no forms, links are live only for
  `http(s)` and `mailto` and open with `rel="noopener noreferrer"`, and WebAssembly is off (`useWasm: false`), so JPEG 2000
  and JBIG2 use PDF.js's JS fallbacks and ICC profiles are skipped, rather than adding `'wasm-unsafe-eval'`. Fonts, character
  maps and decoders come from `/_app/pdfjs/` (`vite.config.ts`). _Why:_ a PDF is data, not a page; nothing in it executes.
- **MUST: invite and API tokens are stored only as hashes** (SHA-256) and shown once. **Share tokens** (`fols_…`) are
  looked up by hash and also stored encrypted (`shares.token_enc`, AES-256-GCM with a key derived from
  `SHARE_TOKEN_KEY`, the share id as additional data), so the owner can copy a link again (`ShareDto.url`). The URL is
  given only to the owner, never in tree markers or public responses. _Why:_ a leak of D1 data alone (an export, a
  restore copy, a logged query) still yields no working link, and losing or rotating the key breaks no link, only the
  showing of older ones (`url: null`).
- **MUST: API tokens (`folt_…`) are limited to an allowlist** (`tokenAllowed` in `server/src/lib/apitoken.ts`):
  `/api/tree`, `/api/folders` (including `POST /api/folders/quick-shares`, so write scope only), `/api/files`,
  `/api/trash`, `/api/shares` and `GET /api/me`. Admin, token management,
  profile, password and logout routes answer `403`. A `read` token may use only `GET`/`HEAD`, and edit-share URLs are
  `null` for it. _Why:_ a leaked token must not take over the account, mint more tokens, reach other users, or turn
  read access into write access through an edit link. New routes are refused to tokens until added to the list.
- **MUST: rendered Markdown is sanitized** (DOMPurify after rendering), Mermaid runs with `securityLevel: 'strict'`,
  and KaTeX with `trust: false` (`web/src/lib/app/viewers/markdown-render.ts`).
- **CSRF:** non-GET `/api/*` requests need `Origin === APP_ORIGIN` or an `X-Folio-Client` header, which cross-site
  forms cannot send. `/api/public/*` is exempt, because the share token in the URL is the credential.
- **Size limits are enforced by the server.** The body is read into memory with the limit applied twice: on
  `Content-Length` before reading, and on the bytes actually received, so a missing or false length cannot get past
  it (`readBody` in `server/src/lib/http.ts`). Unzip checks
  each entry's size and the running total (zip-bomb guard). The SPA checks first using `GET /api/me`, but the server
  is the authority. The limits are Worker vars: `MAX_FILE_BYTES` (25 MiB), `MAX_BUNDLE_BYTES` (100 MiB, also the
  folder zip download cap), `MAX_ZIP_UPLOAD_BYTES` (20 MiB).

## Design

- **Accounts** are invite-only. An admin creates a one-time invite link. On an empty `users` table, the first login
  with `BOOTSTRAP_ADMIN_EMAIL`/`BOOTSTRAP_ADMIN_PASSWORD` creates the admin. The last admin cannot be demoted or
  removed (`409 last_admin`).
- **Passwords:** PBKDF2-SHA256, 100k iterations, which is the most Workers allow.
- **API tokens** are created in Settings (`/settings/tokens`) with a name, a scope and an optional expiry, and are
  sent as `Authorization: Bearer folt_…`; a bearer header wins over the cookie. A password change revokes all of the
  user's tokens in the same batch; deleting a user deletes them. `last_used_at` is written at most once an hour.
  Failed bearer attempts count against the per-IP rate limit. Bearer writes still need `X-Folio-Client` (CSRF is
  unchanged). The only client is the CLI ([cli.md](cli.md)).
- **Sessions:** an HMAC-signed, HttpOnly, `SameSite=Lax` cookie (`folio_session`) that lasts 30 days. `Secure`
  follows `APP_ORIGIN`. The payload carries a password fingerprint, so changing the password ends other sessions.
  Rotating `SESSION_SECRET` signs everyone out.
- **Rate limits** use the `RATE_LIMITER` binding (20 per 60 s). Login and invites are keyed by client IP, and password
  change by user ID. The limiter fails open.
- **Shares** are a `view` or `edit` link on a file or folder, with an optional expiry. A folder share covers
  everything under it, including items added later. Expired, revoked, trashed and out-of-subtree targets all answer
  404, never 403, so nothing leaks about existence. Share pages send `Referrer-Policy: no-referrer`.
- **Edit shares** can save content and create files and folders inside the share. A guest delete goes to the
  **owner's** trash, and guests cannot move items out, rename the shared root, change shares or purge. Edits record
  `updated_by_share_id`.
- **draw.io** is self-hosted under `/drawio/*` with its own looser CSP (`DRAWIO_CSP` in `shared/src/api.ts`), because
  the webapp needs inline scripts and `eval`. The files skip the Worker, so the CSP is sent from `web/static/_headers`
  (checked against `DRAWIO_CSP` by `static-headers.test.ts`).

> **Known debt:** draw.io runs on the **app origin** with `'unsafe-inline' 'unsafe-eval'`, in an iframe without a
> `sandbox` attribute, so a script injected through a crafted `.drawio` file could call `/api` as the signed-in user.
> Do not frame other third-party apps this way. Fix: [proposal](../proposals/drawio-isolation.md).

## Gotchas

- `DEV_SKIP_HOST_CHECK` turns off the user-content host check, because `wrangler dev` rewrites `Host`. It is an
  ordinary var: it must stay out of `wrangler.jsonc` and production.
- Requests without `cf-connecting-ip` share one rate-limit bucket (`'local'`).
- Rotating `RAW_URL_SECRET` only breaks raw links that are already open.
- Without `SHARE_TOKEN_KEY` (or after rotating it), new shares are hash-only and existing ones show `url: null`; the
  SPA offers **Replace link**.

## Change risk

| Area                                          | Risk   | Why                      | Required care                                                    |
| --------------------------------------------- | ------ | ------------------------ | ---------------------------------------------------------------- |
| Raw serving, sandbox CSP, user-content origin | High   | account takeover via XSS | `server/test/raw.test.ts`; never add `allow-same-origin`         |
| App CSP, nonce injection                      | High   | XSS, or a blank app      | `server/test/shell.test.ts`, `web/src/lib/app/csp.test.ts`       |
| Sessions, CSRF, password hashing              | High   | auth bypass, mass logout | `server/test/auth.test.ts`; a hash format change needs migration |
| Share permissions and 404 semantics           | High   | data exposure            | `server/test/shares.test.ts`                                     |
| API tokens, allowlist, scopes, share-token encryption | High | account takeover, data exposure | `server/test/tokens.test.ts`, `server/test/shares.test.ts`; new routes stay off the allowlist unless reviewed |
| Rate limits, size limits                      | Medium | abuse, cost              | keep server checks authoritative                                 |
