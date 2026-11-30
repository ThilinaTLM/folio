# web: agent notes

## ui-sdk

- Before using ui-sdk, follow the ui-sdk skill (`.agents/skills/ui-sdk`) and read `web/node_modules/@ui-sdk/svelte/docs/llms.txt`. To build a new component, also search `web/node_modules/@ui-sdk/svelte/docs/core.md` by heading, and read `rendering.md` next to it.

## Canvas

- Build screens from the kit in `#lib/canvas/index.ts` (gallery at `/design/canvas`). Never add a sidebar, top bar or centred dialog: controls are icon-only `Tool`s in `Island`s that exist only while they apply.
- To add a page, write a component in `web/src/lib/app/pages/` that renders `<Sheet title=…>`, and add a case in `web/src/lib/canvas/views.ts`. Every URL lands on `web/src/routes/(app)/[...rest]`.
- When you add a screen, an island, a menu or a popup, add a scene to `web/src/lib/design/screens.ts` (steps in `web/src/lib/design/showcase/README.md`). Every state is live on `/design/screens`.
- Action labels (menus, tools, buttons) never end in an ellipsis: "Move to", not "Move to…". An ellipsis is only for progress ("Saving…") and truncated text.
- Read and write through the store (`web/src/lib/store`) and `web/src/lib/app/actions.ts`, never `fetch('/api…')` from components. Its API is listed in `web/src/lib/app/README.md`.

## Styling

- Use plain CSS with the tokens in `web/src/lib/styles/tokens.css`. No Tailwind, no shadcn.
- Components use only **semantic** tokens (`--color-*`, `--space-*`…), never the primitive palette (`--gray-*`, `--accent-*`…). `web/src/lib/styles/tokens.test.ts` enforces this.
- Style ui-sdk parts by `[data-slot]` and state attributes in `web/src/lib/styles/components.css`.
- Brand values live only in the `BRAND: Quiet Paper` blocks of `tokens.css` and `fonts.css`.
- Self-host fonts via `@fontsource*`, because the CSP forbids third-party font CDNs.
- Keep each token on one line with its comment: the `/design` pages parse `tokens.css`.
- Never put a `style="…"` attribute in generated markup, because the nonce-only CSP blocks it. Use CSSOM or the helpers in `web/src/lib/app/csp.ts`.

## Gotchas

- `predev`/`prebuild` download draw.io into `web/static/drawio/` (gitignored). If that fails, only the draw.io editor breaks; `FOLIO_SKIP_DRAWIO=1` skips the download.
- `pnpm seed` fills a running local Worker with sample content, using the dev login.
