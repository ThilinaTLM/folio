# Design system

Brand **Quiet Paper**: flat and calm, so the files are what you see. Tokens: `web/src/lib/styles/tokens.css` (the
source of truth: values and one-line uses for every token); fonts `fonts.css`; element defaults `base.css`; ui-sdk
part styles `components.css`; canvas kit `canvas.css`. Gallery: `/design` (color, typography, spacing, components,
kinds, patterns, canvas, screens). Canvas product rules: [canvas.md](canvas.md).

## Rules

- **MUST: components use semantic tokens only** (`--color-*`, `--space-*`, `--type-*`, `--radius*`, `--control-*`,
  `--icon-*`, `--width-*`, `--shadow-float`, `--duration-*`, `--ease-standard`, `--z-*`). Only `tokens.css` uses the
  primitive palette (`--gray-*`, `--accent-*`). _Why:_ re-branding changes the primitive layer and a few mappings, and
  no component. Enforced by `web/src/lib/styles/tokens.test.ts`.
- **MUST: no raw px or rem for spacing, radius, font size or layout width.** The exceptions are 1 px hairlines, 2 px
  focus rings, and intrinsic geometry (switch track, slider thumb, avatar, spreadsheet columns), each with a comment.
- **MUST: brand values live only in the `BRAND: Quiet Paper` blocks** of `tokens.css` and `fonts.css`.
- **MUST: fonts are self-hosted** via `@fontsource*`, because the CSP forbids third-party font CDNs.
- **Plain CSS.** No Tailwind, no shadcn. ui-sdk parts are unstyled; style them by `[data-slot]` and state attributes
  (`data-open`, `data-pressed`, `data-disabled`…) in `components.css`, never by generated class names. Layer order is
  fixed: `@layer ui-sdk, base, components` (`base.css`).
- **Text uses the `font` shorthand with a type style** (`font: var(--type-ui)`). The only weight modifier is
  `--weight-strong`, placed after `font`. Add `--tracking-display` with `title` and `display`.
- **Adding a token:** only when the same value with the same meaning appears in two or more places. A one-off stays a
  local custom property with a comment. Pick existing steps by role; the token's comment says which one is right.
- **Keep every token on one line** (`--name: value; /* use */`) inside `@layer` and `@group` markers. _Why:_ the
  `/design` pages parse `tokens.css` for names, groups and descriptions (`web/src/lib/tokens.ts`).

## Design

```mermaid
flowchart LR
  P["Primitive<br/>--gray-*, --accent-*<br/>(BRAND block)"] --> S["Semantic<br/>--color-*, --space-*, …<br/>light-dark()"]
  S --> C["Components<br/>components.css, canvas.css, .svelte"]
```

- **Light and dark** come from ui-sdk `createColorScheme`, which sets `data-color-scheme` on `<html>`. Semantic colors
  use `light-dark()`. Status, file-kind and folder colors are set directly in the semantic layer with `oklch()`,
  because each has only one or two uses.
- **Scales** (values in `tokens.css`): 8 type styles; 7 space steps on a 4 px grid (`--space-1…12`); radii `--radius`
  8 for everything, `--radius-sm` 4 for small or nested parts (nested radius = outer minus padding),
  `--radius-full` only for round things; controls `--control-sm|md|tool`; icons `--icon-sm|md|tool`; widths
  `--width-tile|panel|form|reading`; `--z-sticky|popover|toast`.
- **Flat.** Surfaces are told apart by a 1 px `--color-border` and one step of tone, never by a lift. There is exactly
  one shadow, `--shadow-float`, and only things that float over the canvas get it (focused window, menus, flyouts,
  tooltips, toasts, the palette).
- **State is tone, not movement.** Hover fills `--color-surface-hover`, press deepens to `--color-surface-active`, and
  selection is a pale accent tint. Nothing moves, scales or springs. Motion is 120 or 200 ms with `--ease-standard`.
- **One quiet accent** (sage). It is for the single primary action, selection, focus and links, never decoration.
  Danger is a tinted button (`--color-danger-subtle` with `--color-danger` text); a solid danger button appears only
  in a `Confirm`.
- **Color goes to content.** File kinds and folders have low-chroma hues; the chrome stays warm paper gray. Viewers sit
  on plain `--color-surface`.
- **Type faces:** Source Serif 4 only for titles, display and the wordmark; Geist for UI; Geist Mono (or tabular
  figures) for sizes, dates, IDs, paths and code.
- **Full width.** App pages never cap their width. Only reading content and single-column forms have a measure
  (`--width-reading`, `--width-form`; a page-wide document such as a shared Markdown file uses `--width-document`, with
  tables, code and diagrams allowed out to `--width-wide`).
- **Icons are all ours**, with no icon library. UI glyphs are in `web/src/lib/icons/index.ts`, rendered by `Icon`: a
  24 grid, one 1.5 round line, no fills, named for meaning (`Move`, `Share`), static markup only. Files and folders use
  `FileIcon`/`FolderIcon` (a tinted, outlined folded sheet or tabbed pocket). Window controls use `WindowGlyph` on a
  16 grid. Check new glyphs at 16 and 20 px on `/design/kinds`.

## Accessibility

- WCAG AA contrast: `--color-fg`, `--color-fg-muted`, `--color-fg-subtle` and `--color-accent-text` on `--color-bg`
  and `--color-surface`; `--color-accent-fg` on `--color-accent`. `/design/color` prints the ratios in both schemes.
- Every interactive part has a `:focus-visible` ring in `--color-focus`, never removed without a replacement.
- `prefers-reduced-motion: reduce` sets durations near zero.
- State is never shown by color alone; add an icon, text or shape.

## Gotchas

- `web/src/lib/styles/tokens.test.ts` fails on any `var(--gray-*)` or `var(--accent-*)` outside `tokens.css`
  (plus two sample-text allow-list entries). Raw values (hex, `oklch()`, px) are not checked; review those by eye.
- Runtime-injected `<style>` must carry the CSP nonce from `<meta property="csp-nonce">`
  ([security.md](security.md)).

## Change risk

Low and local, except for the primitive layer and semantic mappings, which touch every screen: check `/design/color`
(contrast in both schemes) and `/design/screens`.
