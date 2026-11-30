# Folio: agent notes

- Read `docs/architecture/README.md` (principles, change risk) and `docs/architecture/glossary.md` before design changes, then the page for the area you touch.
- Take extra care with the high-risk areas: D1 schema and migrations, user-content isolation (raw serving, CSP, sandbox), and `server/wrangler.jsonc`.
- Put new ideas and unbuilt work in `docs/proposals/`. After implementing a proposal, decommission it into architecture.
- Update affected architecture pages in the same change when behaviour or rules change.

## Commands

- Before calling work done, run `pnpm lint && pnpm check && pnpm test` from the root. CI also runs `pnpm build`. Fix formatting with `pnpm format`.
- To run one test file: `pnpm --filter server test test/cron.test.ts`, `pnpm --filter web test src/lib/store/tree.test.ts`, `pnpm --filter @folio/shared test src/ids.test.ts`. Pass the path without `--`; with `--`, Vitest runs every file.
- For local dev, run `cp server/.dev.vars.example server/.dev.vars` once, then `pnpm dev`. The Worker runs on 8787 and Vite on 5173, and the dev login is `admin@folio.local` / `folio-dev-password`.

## Conventions

- Define request and response shapes in `shared/src/api.ts` first; `server/` and `web/` both import `@folio/shared` and never each other.
- Never commit `server/.dev.vars` or secrets. Production secrets go through `wrangler secret put` (`docs/deploy.md`).
