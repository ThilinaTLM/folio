# Security

Part of the [Folio proposals](README.md). HTML details: [file-kinds.md](file-kinds.md#html).

## Auth

- Passwords: PBKDF2-SHA256 (WebCrypto), as in Inkwell.
- Sessions: HMAC-signed HttpOnly, `SameSite=Lax` cookies.
- Share tokens: 32 random bytes with a prefix (`fols_`). Only SHA-256 hashes are stored, and the token is shown once.
- **CSRF.** State-changing requests authenticated by cookie must have a matching `Origin` header, or a custom header (e.g. `X-Folio-Client`) that cross-site forms cannot send.
- **Rate limits** (Workers rate-limiting binding) apply to login and invite acceptance.

## Share links

- Links that expire or are revoked return 404, not 403, so nothing leaks about whether a file exists. Trashed targets also return 404.
- Share pages send `Referrer-Policy: no-referrer`, so the token does not leak through the `Referer` header.
- **Folder edit shares** allow: create files and folders inside the shared folder, and update the content of files inside it. **Delete** moves the item to the **owner's trash** (recoverable). Guests cannot move items out of the shared folder, rename the shared root, change shares, or purge the trash.
- Files record `updated_by_share_id` for edits made through an edit share, so the owner can see which link made the last change.

## Content

- **Sanitization.** Rendered Markdown is sanitized (an allow-list HTML sanitizer after rendering). Mermaid runs with `securityLevel: 'strict'`. KaTeX runs with `trust: false`.
- **SVG is not on the inline safe list.** SVG can carry script, so it is served with `Content-Disposition: attachment` or inside the sandbox, never inline in the app origin.
- Uploaded generic files are served with `Content-Disposition: attachment`, except for a safe list of inline types (images except SVG, PDF, plain text, video). Every response sets `X-Content-Type-Options: nosniff`.
- **HTML sandbox.** User HTML is served with `Content-Security-Policy: sandbox allow-scripts allow-forms allow-popups allow-modals` and no `allow-same-origin`.
  - Such an iframe has an opaque origin, so `SameSite=Lax` session cookies are **not sent** when bundle subresources load. `/raw` therefore uses **short-lived signed capability paths** (`/raw/t/<signed>/…`), not cookies. The signature covers file, content hash and expiry.
  - **Separate hostname.** User content is served from `folio-usercontent.tlmtech.dev`, so even a sandbox escape does not share an origin with the app. This is defense in depth.
- **App CSP.** The SPA uses a strict CSP with a nonce for inline styles and scripts (see [design-system.md](design-system.md#csp-nonce)). Fonts and assets are same-origin.

## Limits

- **Size limits** are Worker `vars` in `server/wrangler.jsonc` ([infrastructure.md](infrastructure.md)), so changing one
  is a config change and a deploy:

  | Var | Default | Applies to |
  |---|---|---|
  | `MAX_FILE_BYTES` | 25 MiB | Every single blob: file content (create, save, public edit, copy) and each bundle asset |
  | `MAX_BUNDLE_BYTES` | 100 MiB | Sum of `size` over a bundle manifest, checked at commit |
  | `MAX_ZIP_UPLOAD_BYTES` | 20 MiB | The `application/zip` body for server-side unzip (the Worker has 128 MB of memory). Larger bundles use the per-asset flow ([api.md](api.md)) |

- **Enforcement.** The Worker rejects a request whose `Content-Length` is over the limit before reading the body, and
  counts bytes while streaming to R2 so a missing or false `Content-Length` cannot get past it; an over-limit stream
  is aborted and the partial blob deleted. Unzip also checks each entry's uncompressed size and the running total
  (zip-bomb guard). Over-limit requests fail with `413` and code `file_too_large` (or `bundle_too_large`), with
  `details: { limit, size }`.
- **The web UI checks first.** `GET /api/me` returns the limits; the SPA refuses over-limit files before uploading
  (drop, picker, paste) and names the file and the limit in the error. The server check remains the authority.
