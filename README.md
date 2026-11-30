# Folio

A self-hosted, Cloudflare-native place to **store, share, view and lightly edit** files, built for the artifacts AI
agents produce. Content is made elsewhere; Folio keeps it in plain source formats, shows it well, and lets you share it
by link.

Runs as one Cloudflare Worker (Hono) with D1 for metadata and R2 for file bytes. The web app is a SvelteKit SPA.

## Features

- **Folder graph UI.** No sidebar or top bar: your folders fill the window as a graph, and files, Recent, Shared links,
  Trash, Settings and Admin open in floating windows over it. A prompt (`Ctrl/⌘ K`) searches and runs actions.
- **Native formats.** Markdown, Excalidraw, draw.io, CSV and HTML are stored as plain text and download unchanged. Other
  files (images, PDF, video, text…) are viewed inline or downloaded.
- **Light editing** in the browser for each text kind. Saves are last-write-wins; there is no version history.
- **HTML bundles.** A folder or small `.zip` with `index.html` is served as a sandboxed site.
- **Sharing** of a file or folder by link, view or edit permission, optional expiry, revocable.
- **Trash** with restore and a 30-day purge.
- **Invite-only accounts** with an admin page.
- **Fast client.** The whole tree is cached locally and writes are optimistic, with rollback on error.

See the [user guide](docs/user-guide.md).

## Quick start

Requires Node 24+ and pnpm (see `.nvmrc` and `packageManager`).

```sh
pnpm install
cp server/.dev.vars.example server/.dev.vars   # once; holds working dev values
pnpm dev
```

`pnpm dev` applies local migrations, then runs the Worker (<http://localhost:8787>) and Vite (<http://localhost:5173>).
Open **5173** and sign in with `admin@folio.local` / `folio-dev-password` (the first login creates the admin). Restart
after editing `.dev.vars`. Local D1/R2 state lives in `server/.wrangler/state/`; delete it to start over.

The first `pnpm dev` or `pnpm build` downloads the pinned draw.io webapp (needs network and `tar`); a failure only
disables the draw.io editor. Set `FOLIO_SKIP_DRAWIO=1` to skip it.

With the Worker running, `pnpm seed` fills your local account with a sample tree (a file of every kind, an HTML bundle,
media). It is idempotent and reads `FOLIO_URL`, `FOLIO_EMAIL` and `FOLIO_PASSWORD` (defaults: the dev login).

## Repository layout

```
shared/   TypeScript package @folio/shared: kinds, limits, name/path rules, ids, error codes, Zod API schemas
server/   Cloudflare Worker: Hono routes, Drizzle schema + D1 migrations, R2 services, tests, wrangler.jsonc
web/      SvelteKit SPA (Svelte 5, ui-sdk, plain CSS tokens): canvas kit, app screens, client cache
docs/     architecture (decisions and rules), proposals (unbuilt work), user guide, deploy
```

## Scripts

Run from the repo root.

| Command                                      | What it does                                                         |
| -------------------------------------------- | -------------------------------------------------------------------- |
| `pnpm dev`                                   | local migrate, then Worker and web dev server                        |
| `pnpm build`                                 | build the SPA, then a dry-run bundle of the Worker                   |
| `pnpm test`                                  | `shared`, `server` and `web` tests                                   |
| `pnpm check`                                 | type checks for `shared`, `server`, `web`                            |
| `pnpm lint` / `pnpm format`                  | Prettier check (plus web lint) / Prettier write                      |
| `pnpm seed`                                  | fill a running local Worker with sample content                      |
| `pnpm db:generate`                           | generate a Drizzle migration after editing `server/src/db/schema.ts` |
| `pnpm migrate:local` / `pnpm migrate:remote` | apply D1 migrations locally / to production                          |
| `pnpm deploy`                                | build, migrate remote, `wrangler deploy`                             |
| `pnpm --filter web test`                     | web unit tests (client cache)                                        |

## Testing

- `pnpm test` runs the `shared` unit tests, the server suite (Vitest in a real local workerd with D1 and R2) and the web client-cache tests.
- The server tests build on the SPA assets directory, so run `pnpm --filter web build` first on a clean checkout.
- `pnpm --filter web test` runs the client cache tests.
- CI (`.github/workflows`) runs lint, check, build and test.

## More

- [Docs index](docs/README.md) · [Architecture](docs/architecture/README.md) · [User guide](docs/user-guide.md) ·
  [Deploy](docs/deploy.md)
- Agent notes: [AGENTS.md](AGENTS.md), [server/AGENTS.md](server/AGENTS.md), [web/AGENTS.md](web/AGENTS.md)
