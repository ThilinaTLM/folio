# Security

Part of the [Folio proposals](README.md). HTML details: [file-kinds.md](file-kinds.md#html).

## Auth

- Passwords: PBKDF2-SHA256 (WebCrypto), as in Inkwell.
- Sessions: HMAC-signed HttpOnly, `SameSite=Lax` cookies.
- API and share tokens: 32 random bytes with a prefix (`fol_`, `fols_`). Only SHA-256 hashes are stored, and the token is shown once.
- **CSRF.** State-changing requests authenticated by cookie must have a matching `Origin` header, or a custom header (e.g. `X-Folio-Client`) that cross-site forms cannot send. Bearer-token requests are exempt.
- **Rate limits** (Workers rate-limiting binding) apply to login, `POST /api/auth/token`, invite acceptance, and public form submissions.

## Share links

- Links that expire or are revoked return 404, not 403, so nothing leaks about whether a file exists. Trashed targets also return 404.
- Share pages send `Referrer-Policy: no-referrer`, so the token does not leak through the `Referer` header.
- **Folder edit shares** allow: create files and folders inside the shared folder, and update the content of files inside it. **Delete** moves the item to the **owner's trash** (recoverable). Guests cannot move items out of the shared folder, rename the shared root, change shares, or purge the trash.
- Revisions store `author_share_id` for edits made through an edit share, so the owner can see who changed what.

## Content

- **Sanitization.** Rendered Markdown is sanitized (an allow-list HTML sanitizer after rendering). Mermaid runs with `securityLevel: 'strict'`. KaTeX runs with `trust: false`. Guest comments are sanitized the same way.
- **SVG is not on the inline safe list.** SVG can carry script, so it is served with `Content-Disposition: attachment` or inside the sandbox, never inline in the app origin.
- Uploaded generic files are served with `Content-Disposition: attachment`, except for a safe list of inline types (images except SVG, PDF, plain text, video). Every response sets `X-Content-Type-Options: nosniff`.
- **HTML sandbox.** User HTML is served with `Content-Security-Policy: sandbox allow-scripts allow-forms allow-popups allow-modals` and no `allow-same-origin`.
  - Such an iframe has an opaque origin, so `SameSite=Lax` session cookies are **not sent** when bundle subresources load. `/raw` therefore uses **short-lived signed capability paths** (`/raw/t/<signed>/…`), not cookies. The signature covers file, version and expiry.
  - **Separate hostname.** User content is served from e.g. `folio-usercontent.<domain>`, so even a sandbox escape does not share an origin with the app. This is defense in depth.
- **App CSP.** The SPA uses a strict CSP with a nonce for inline styles and scripts (see [design-system.md](design-system.md#csp-nonce)). Fonts and assets are same-origin.

## Limits

- Public form submissions are rate-limited per share and IP, with a size limit of 64 KB per response.
- Content limits: 25 MB per file and 100 MB per HTML bundle (configurable). Bundles larger than the Worker body limit use the per-asset upload flow ([api.md](api.md)).
