# Folio — agent notes

## ui-sdk (web/)

The web UI uses [ui-sdk](https://ui-sdk.dev) (`@ui-sdk/svelte` + `@ui-sdk/core`, unstyled headless components).

Before using ui-sdk, follow the ui-sdk skill if it's installed (`.agents/skills/ui-sdk`), and read
`web/node_modules/@ui-sdk/svelte/docs/llms.txt`. To build a new component, also search
`web/node_modules/@ui-sdk/svelte/docs/core.md` by heading, and read `rendering.md` next to it.

## Styling rules

- Plain CSS driven by design tokens in `web/src/lib/styles/tokens.css`. No Tailwind, no shadcn.
- Components may only use **semantic** tokens (`--color-*`, `--space-*`, ...), never the primitive palette (`--gray-*`, `--accent-*`, ...).
- ui-sdk parts are styled by `[data-slot]` and state attributes in `web/src/lib/styles/components.css`.
- Brand values live only in the `BRAND: replace` blocks of `tokens.css` and `fonts.css`.
- Fonts are self-hosted via `@fontsource*` (CSP forbids third-party font CDNs).
