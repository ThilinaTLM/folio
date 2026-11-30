# Isolate the draw.io editor from the app origin

**Status:** Draft · **Labels:** debt, security, ui

## Problem

The self-hosted draw.io webapp is served from the app origin under `/drawio/*` with a CSP that allows
`'unsafe-inline' 'unsafe-eval'` (`DRAWIO_CSP` in `shared/src/api.ts`, sent from `web/static/_headers`). `DrawioEditor.svelte` frames it
without a `sandbox` attribute. Any script that runs inside draw.io, for example through a parser bug triggered by a
crafted `.drawio` file, has the app's origin: it can call `/api/*` with the session cookie and set `X-Folio-Client`.
That is full account access. It breaks principle 2 in [architecture](../architecture/README.md) and is recorded as
debt in [security.md](../architecture/security.md).

## Current state

- draw.io talks to the app through the embed protocol (`postMessage`), so it does not need same-origin access.
- User-content serving already has an isolated origin (`USERCONTENT_ORIGIN`) with signed paths.
- `DRAWIO_CSP` sets `frame-ancestors 'self'`.
- `/drawio/*` skips the Worker (static assets, `wrangler.jsonc`), so it already answers on the user-content host too;
  option 1 would need a host-specific `_headers` rule or a Worker route there, and the app-host copy removed.

## Options

1. **Serve draw.io from the user-content origin.** Static assets under `/drawio/*` on `USERCONTENT_ORIGIN`, with
   `frame-ancestors` set to `APP_ORIGIN`; the app validates `postMessage` origins. This gives the strongest
   isolation, but cross-origin `postMessage` handling must be checked, and local dev uses `127.0.0.1:8787`.
2. **Sandbox the iframe** (`sandbox="allow-scripts allow-downloads …"` without `allow-same-origin`). This is a small
   change, but draw.io may need storage or same-origin features, which would need testing in view and edit modes.
3. **Both.** Defence in depth, as for HTML content.

## Recommendation

Option 1, plus the sandbox from option 2 if draw.io still works with it.

## Open questions

- Does draw.io's embed mode work without `allow-same-origin` (fonts, `localStorage`, export)?
- Should Excalidraw assets get the same treatment? They run in-app as a React island, not in a frame.
