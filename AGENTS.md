# Folio — agent notes

## ui-sdk (web/)

The web UI uses [ui-sdk](https://ui-sdk.dev) (`@ui-sdk/svelte` + `@ui-sdk/core`, unstyled headless components).

Before using ui-sdk, follow the ui-sdk skill if it's installed (`.agents/skills/ui-sdk`), and read
`web/node_modules/@ui-sdk/svelte/docs/llms.txt`. To build a new component, also search
`web/node_modules/@ui-sdk/svelte/docs/core.md` by heading, and read `rendering.md` next to it.

## The canvas (web/src/lib/canvas)

The app has no sidebar or top bar: the folder graph fills the window, everything else opens in floating windows over it
(a small window manager, `lib/canvas/wm.svelte.ts`), and controls are icon-only `Tool`s in `Island`s that exist only
while they apply. Build screens from the kit in `#lib/canvas/index.ts`; rules in `docs/proposals/canvas.md`, gallery at
`/design/canvas`. Every screen and state is live on `/design/screens` (the real app in frames, on fixture data): when
you add a screen, an island, a menu or a popup, add a scene to `lib/design/screens.ts` (see `lib/design/showcase/`). A new page is a component in `lib/app/pages/` that renders `<Sheet title=…>` (the window chrome) plus a
case in `lib/canvas/views.ts`; every URL lands on `routes/(app)/[...rest]` and the layout opens its window.

Action labels (menus, tools, buttons) never end in an ellipsis: "Move to", not "Move to…". An ellipsis is only
for progress ("Saving…") and truncated text.

## Styling rules

- Plain CSS driven by design tokens in `web/src/lib/styles/tokens.css`. No Tailwind, no shadcn.
- Components may only use **semantic** tokens (`--color-*`, `--space-*`, ...), never the primitive palette (`--gray-*`, `--accent-*`, ...).
- ui-sdk parts are styled by `[data-slot]` and state attributes in `web/src/lib/styles/components.css`.
- Brand values live only in the `BRAND: replace` blocks of `tokens.css` and `fonts.css`.
- Fonts are self-hosted via `@fontsource*` (CSP forbids third-party font CDNs).
