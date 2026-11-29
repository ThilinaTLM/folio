# Design system

Part of the [Folio proposals](README.md). Web stack: [web-ui.md](web-ui.md).

The design system is built first ([delivery-plan.md](delivery-plan.md)). It lives in `web/`, and its overview pages are the review surface for the brand.

## Goals

- **One token source**, written as CSS custom properties in `web/src/lib/styles/tokens.css`. Nothing else defines colors, sizes or timings.
- **Components use semantic tokens only.** They never reference the primitive palette (`--gray-*`, `--accent-*`) or raw values.
- **Light and dark** through ui-sdk `createColorScheme`. It sets `data-color-scheme="system|light|dark"` on `<html>`. CSS maps that attribute to the `color-scheme` property, and semantic color tokens use `light-dark()`.
- **Self-hosted fonts** (`@fontsource` packages). No third-party font CDN, because of the CSP.
- **Plain CSS.** No Tailwind, no shadcn. ui-sdk components are unstyled; we style them.

## Look and feel

**Quiet Paper.** Flat and calm. The aim is software that feels like **clean sheets on a warm desk**: nothing raised,
nothing bouncing, and the color left to the content. Four rules carry the brand. Everything else stays out of the way.

1. **Flat.** Surfaces are told apart by a 1 px hairline (`--color-border`) and one step of tone (`--color-bg` →
   `--color-surface`), never by a lift. There is exactly **one shadow**, `--shadow-float`, and only things that float
   over the canvas get it: the focused window, menus, flyouts, rich tooltips, toasts, the palette. Islands, graph
   nodes, cards and buttons have none.
2. **Tone for state.** Hover fills (`--color-surface-hover`), press deepens the fill (`--color-surface-active`),
   selection is a pale accent tint. Nothing moves, scales or bevels when pressed.
3. **The sheet.** The folded-corner sheet from the logo is the base of the file icons ([File and folder icons](#file-and-folder-icons)).
   The folder holds sheets. The motif is not used as decoration anywhere else.
4. **A quiet serif for titles.** Source Serif 4 (with optical sizes) at 600, used only for page titles, the display
   style and the wordmark. UI text is Geist. Metadata (sizes, dates, IDs, paths) is Geist Mono or uses tabular figures.

Rules that keep it calm:

- **One radius.** Fewer options, more consistency: `--radius` (8) for everything (buttons, inputs, rows, cards, menus, popovers, tooltips, dialogs, windows, canvas islands, graph nodes). `--radius-sm` (4) for small parts (checkbox, tag, kbd) and for anything nested in a padded surface (menu items, tools in an island), since a nested radius is the outer radius minus the padding: an 8 px menu with 4 px padding holds 4 px items. `--radius-full` only for things that are round (avatars, switches, radios, count badges, dots, progress); no pill-shaped buttons or bars.
- **Hairlines, chosen deliberately.** Every surface has a 1 px `--color-border`. Inputs and secondary buttons use `--color-border-strong`. Lists are divided by spacing and hover fills, not by a rule between every row.
- **One quiet accent.** Sage (`--accent-*`, hue 170, low chroma) is for the single primary action in a view, the current selection, focus and links. It is never decoration. Danger is a muted terracotta, shown as a tinted button (`--color-danger-subtle` + `--color-danger` text), so it can't be mistaken for the primary. A solid danger button appears only inside a confirmation dialog.
- **Color goes to content, softly.** File kinds and folders keep their hues but at low chroma (about 0.08), so a listing reads as a calm set of tints. The chrome stays warm paper gray.
- **Spacing rhythm.** A 4 px base and seven steps (`--space-1…12`), picked by role ([Token set](#token-set)). Controls are 28 or 36 px (`--control-sm|md`); list rows are 36 px. Page gutter 32 px. Sections 48 px apart.
- **Icons.** All ours, no icon library, all flat line drawings. UI glyphs live in `lib/icons` and render through `Icon`, sized with `--icon-sm` (16, in controls and rows) or `--icon-md` (20, standalone); files and folders use `FileIcon` / `FolderIcon`. See [UI icons](#ui-icons).
- **Use the full width.** App pages never cap their width or centre themselves. Only reading content (rendered Markdown) and single-column form inputs have a measure (`--width-reading`, `--width-form`).
- **The canvas.** No sidebar, no top bar, no page headers. The folder graph fills the window over a faint dot grid; everything else is a sheet over it; controls sit in solid islands, tabs flush with the window's edges (no glass, no blur, no margin), and exist only while they apply. Icon-only controls with rich tooltips. Build screens from the canvas kit (`lib/canvas`, gallery `/design/canvas`); the rules are in [canvas.md](canvas.md).
- **Motion** is short (120–200 ms) with one easing, `--ease-standard`. Popups fade; windows slide. Nothing springs, scales on press or wiggles on hover.

## UI icons

Every glyph in the UI is drawn for Folio (`web/src/lib/icons/index.ts`, gallery at `/design/kinds`). They speak the
same language as the file and folder icons, so a toolbar and a listing look like one set:

- A 24 × 24 grid with a 3 px margin (live area 4–20), corners at radius 2 on boxes.
- **One line, no fills.** A 1.5 stroke with round caps and joins (set once by `Icon`), so a 16 px icon draws a 1 px
  line. There are no tinted bodies and no second weight. Only things too small to stroke (dots, eyes, the ends of an
  ellipsis) are solid (`class="s"`).
- As few strokes as the meaning needs: a bin is a lid, a body and two lines, not a drawing of a bin.
- File glyphs reuse the folded-corner sheet; folder glyphs reuse the tabbed folder with its straight pocket line.
- Names say what the glyph means (`Move`, `Share`, `Agent`, `Recenter`), not what it depicts.
- A glyph is a frozen `{ name, body }` with static markup, never built from user input. Add one by drawing it on the
  grid and exporting it from the index; check it at 16 and 20 px in the gallery.
- Window controls use `WindowGlyph` (a 16 px grid) with the same 1.5 line.

## File and folder icons

Files and folders get a **custom icon set** (`FileIcon.svelte`, `FolderIcon.svelte`). It is designed on a 24 × 24 grid and shown at 16, 20, 24, 32 and 48 px. Both are flat: a light tint of the color, an outline in the color, and nothing else (no shading, no white-on-color glyphs).

- **File = a sheet.** A sheet of paper with a folded top-right corner. The paper is the surface with 14 % of the kind color; the outline, the fold and the glyph are drawn in the kind color, and the fold is a deeper tint. One line glyph per kind in the lower part of the sheet: markdown `#`, excalidraw a scribble loop, drawio two connected nodes, sheet a 2 × 2 grid, html `</>`. Plain files use a neutral sheet, with a glyph for common types (image, PDF, video, audio, archive, text) or none.
- **Folder = a tabbed pocket.** A back panel with a tab (34 % tint) and a straight front pocket (18 % tint), both outlined in the folder color. When the folder has items, a sheet of paper peeks out between them; an empty folder shows none. An emoji, if set, sits on the pocket.
- **Badges** in the bottom-right corner, with a ring in the background color: _shared_ (link), _pinned_.
- **Line weight follows size.** Strokes are in grid units and thicken on small icons (1.5 at 16 px, 1 at 48 px for the outline) so every size draws about a 1–2 px line. At 16 px the glyph drops detail.

## Token architecture

Two layers.

```mermaid
flowchart LR
  P["Primitive palette<br/>--gray-*, --accent-*"] --> S["Semantic tokens<br/>--color-bg, --color-fg,<br/>--color-accent, ..."]
  S --> C["Components<br/>(only use semantic tokens)"]
```

Re-branding means changing the primitive layer (and a few semantic mappings, fonts and radii values). Components do not change.

```css
:root {
  color-scheme: light dark;
}
:root[data-color-scheme='light'] {
  color-scheme: light;
}
:root[data-color-scheme='dark'] {
  color-scheme: dark;
}

:root {
  --color-bg: light-dark(var(--gray-0), var(--gray-950));
  --color-fg: light-dark(var(--gray-900), var(--gray-50));
}
```

### Primitive layer

Raw palette. The values come from the Quiet Paper direction ([Brand direction](#brand-direction)).

| Token        | Steps                                          |
| ------------ | ---------------------------------------------- |
| `--gray-*`   | `0`, `50`, `100`, `200` … `900`, `950`, `1000` |
| `--accent-*` | `50`, `100` … `900`, `950`                     |

Status colors (danger, success, warning, info), file-kind and folder colors are set directly in the semantic layer with `oklch()` values. Each has only one or two uses, so a full 11-step palette for each would be unused weight. Add a palette only when a hue needs several steps.

### Semantic layer

Semantic tokens for type, space, radius, size, elevation, motion and layering are in the [Token set](#token-set).

**Color**

| Token                                                                                                                                     | Use                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `--color-bg`                                                                                                                              | App background                                                                                    |
| `--color-bg-subtle`                                                                                                                       | Banded areas, quiet nodes                                                                         |
| `--color-surface`                                                                                                                         | Cards, inputs, menus, popovers, dialogs (edged by a hairline; floating ones add `--shadow-float`) |
| `--color-surface-hover`                                                                                                                   | Hover fill                                                                                        |
| `--color-surface-active`                                                                                                                  | Pressed / selected fill                                                                           |
| `--color-fg`                                                                                                                              | Primary text                                                                                      |
| `--color-fg-muted`                                                                                                                        | Secondary text                                                                                    |
| `--color-fg-subtle`                                                                                                                       | Meta, placeholders, hints (4.5:1 on `--color-bg` and `--color-surface`)                           |
| `--color-border`                                                                                                                          | Default border                                                                                    |
| `--color-border-strong`                                                                                                                   | Input borders, emphasis                                                                           |
| `--color-accent`                                                                                                                          | Primary buttons, selection                                                                        |
| `--color-accent-hover`                                                                                                                    | Hover state of accent                                                                             |
| `--color-accent-fg`                                                                                                                       | Text on `--color-accent`                                                                          |
| `--color-accent-subtle`                                                                                                                   | Tinted accent background                                                                          |
| `--color-accent-text`                                                                                                                     | Accent-colored text and links                                                                     |
| `--color-focus`                                                                                                                           | Focus ring                                                                                        |
| `--color-danger`, `--color-danger-subtle`                                                                                                 | Errors, destructive actions                                                                       |
| `--color-success`, `--color-success-subtle`                                                                                               | Success                                                                                           |
| `--color-warning`, `--color-warning-subtle`                                                                                               | Warnings                                                                                          |
| `--color-info`, `--color-info-subtle`                                                                                                     | Info                                                                                              |
| `--color-kind-markdown`, `--color-kind-excalidraw`, `--color-kind-drawio`, `--color-kind-sheet`, `--color-kind-html`, `--color-kind-file` | File-kind colors                                                                                  |

## Token set

The vocabulary is **small and fixed, and there is one way to do each thing.** A designer or an agent building a screen should never choose between 12 px and 13 px, or between three nearly equal radii. Each group below has few steps, and each step has a role. If two steps seem to fit, the usage table says which one is right. Consistency matters more than options.

Rules for everyone writing CSS:

- Use **semantic tokens only**. No primitive palette (`--gray-*`, `--accent-*`) in components.
- No raw px or rem for spacing, radius or font size. Allowed exceptions: 1 px borders and hairlines, 2 px focus rings, and intrinsic component geometry (switch track, slider thumb, avatar sizes), each with a short comment. Layout widths (`max-width`, grid column minimums, panel and dialog widths) are not spacing: they use the `--width-*` tokens, see [Layout widths](#layout-widths).
- Set text with the `font` shorthand and a type style. There are no separate size or line-height tokens. The one weight modifier is `--weight-strong`, placed **after** the `font` declaration (see [Type](#type)).
- **Adding a token.** Add a token only when the same value with the same meaning appears in **two or more places**. A one-off value stays local, as a custom property on the component with a comment. A new meaning that reuses an existing value gets no new token. Pick the existing step by its role.

### Type

Eight styles, applied as `font: var(--type-*)`. Add `letter-spacing: var(--tracking-display)` with `title` and `display`. The root font size is the browser default, so rem scales with user settings.

| Style            | Size / line           | Use                                        |
| ---------------- | --------------------- | ------------------------------------------ |
| `--type-caption` | 12 / 16               | Meta, timestamps, badges, hints            |
| `--type-ui`      | 14 / 20               | **Default** UI text: rows, controls, menus |
| `--type-label`   | 14 / 20, 500          | Labels, names, emphasized UI text          |
| `--type-body`    | 16 / 26               | Reading only: rendered Markdown            |
| `--type-heading` | 20 / 28, 600          | Dialog and panel titles, Markdown h2       |
| `--type-title`   | 26 / 32, display face | Page titles: folder and file names         |
| `--type-display` | 34 / 40, display face | Public pages: share landing, empty states  |
| `--type-code`    | 13 / 20, mono         | Code, paths, IDs                           |

**Weight.** `--weight-strong` (600) is the only allowed weight modifier. Write `font: var(--type-caption); font-weight: var(--weight-strong);`. Use it for section labels, table header cells, the password-strength emphasis, and `<strong>` (set once in `base.css`). Do not write numeric weights anywhere else.

Families: `--font-display` (Source Serif 4, titles and the wordmark only), `--font-sans` (Geist, everything else), `--font-mono` (Geist Mono, paths, IDs, sizes, code). A family token may be used alone, for inline code that inherits its size.

`base.css` maps the elements: body is `ui`, `h1` is `title`, `h2` is `heading`, `h3` and `h4` are `label` (sans face). The `.prose` class (in `components.css`) styles rendered Markdown with `body` text.

### Space

Seven steps on a 4 px grid.

| Token        | px  | Use                                                          |
| ------------ | --- | ------------------------------------------------------------ |
| `--space-1`  | 4   | Icon to text in tight chips; menu and list container padding |
| `--space-2`  | 8   | Default gap in a row; row and small-control padding          |
| `--space-3`  | 12  | Control padding; gap between label, input and hint           |
| `--space-4`  | 16  | Card padding; gap between cards                              |
| `--space-6`  | 24  | Panel and dialog padding; gap between groups                 |
| `--space-8`  | 32  | Page gutter                                                  |
| `--space-12` | 48  | Gap between page sections                                    |

### Radius

| Token           | px    | Use                                                                                                     |
| --------------- | ----- | ------------------------------------------------------------------------------------------------------- |
| `--radius`      | 8     | Everything: controls, rows, cards, menus, popovers, tooltips, dialogs, windows, islands, graph nodes    |
| `--radius-sm`   | 4     | Small parts (checkbox, tag, kbd) and things nested in a padded surface (menu items, tools in an island) |
| `--radius-full` | round | Only round things: avatars, switches, radios, count badges, dots, progress                              |

Nested radius = outer radius minus the padding between: an 8 px surface with 4 px padding holds 4 px rows. Nothing nests deeper than that.

### Size

| Token          | px  | Use                                          |
| -------------- | --- | -------------------------------------------- |
| `--control-sm` | 28  | Dense: toolbars, table cells, inline actions |
| `--control-md` | 36  | Default: buttons, inputs, and list rows      |
| `--icon-sm`    | 16  | Icons in controls and rows                   |
| `--icon-md`    | 20  | Standalone icons: headers, empty states      |

There is no large control. Components take `size="sm" | "md"`.

### Layout widths

Every width in app code maps to one of these. Consistency beats pixel-perfect: a panel that was 22 rem becomes `--width-panel`. A raw width is allowed only for intrinsic geometry (switch track, kbd, visually-hidden 1 px, chart columns, spreadsheet columns) and carries a comment.

| Token             | Value  | Use                                                                                         |
| ----------------- | ------ | ------------------------------------------------------------------------------------------- |
| `--width-tile`    | 15rem  | Min width of a grid tile (files, folders, cards); narrow select filters; section nav column |
| `--width-panel`   | 20 rem | Side panels: preview pane; min width of a flexible field                                    |
| `--width-form`    | 28 rem | Single-column forms, auth card, toasts                                                      |
| `--width-reading` | 42 rem | Reading measure: Markdown, reading-width sheets, the palette                                |

Dialogs have two sizes, `sm` (`--width-form`, default; `md` is a backward-compatible alias) and `lg` (`--width-reading`). Drawers take `size="panel" | "reading"`.

### Elevation and motion

| Token                      | Use                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `--shadow-float`           | The only shadow: focused window, menus, flyouts, rich tooltips, toasts, the palette |
| `--duration-fast` (120 ms) | Hover, press, color changes                                                         |
| `--duration-slow` (200 ms) | Popups, windows, larger movement                                                    |
| `--ease-standard`          | Every transition                                                                    |

Everything else is flat: a 1 px `--color-border` is the edge of a surface. There is no shadow scale, no bevel and no
spring; press is a deeper fill (`--color-surface-active`).

### Layering

`--z-sticky` (10, sticky headers and toolbars), `--z-popover` (50, menus, flyouts, tooltips), `--z-toast` (200). Windows stack inside the canvas by their own order.

## Styling ui-sdk parts

ui-sdk components (`@ui-sdk/svelte`, built on `@ui-sdk/core`) are unstyled. They expose `data-slot` attributes and state attributes (`data-open`, `data-pressed`, `data-disabled`, …).

- **Style by `[data-slot="…"]` and state attributes**, not by generated class names.
- **Declare `@layer ui-sdk;` first** in the global stylesheet, so layer order is fixed and our styles win predictably. Component styles go in a later layer.
- Colors, sizes, radii and timings come only from semantic tokens.
- Keep component CSS in `web/src/lib/components/*` next to the Svelte wrapper.

```css
@layer ui-sdk, base, components, utilities;

@layer components {
  [data-slot='button'] {
    height: var(--control-md);
    padding-inline: var(--space-3);
    border-radius: var(--radius);
    background: var(--color-accent);
    color: var(--color-accent-fg);
    transition: background var(--duration-fast) var(--ease-standard);
  }
  [data-slot='button']:hover {
    background: var(--color-accent-hover);
  }
  [data-slot='button'][data-disabled] {
    opacity: 0.5;
  }
}
```

### CSP nonce

The app CSP forbids inline styles without a nonce. Use Vite `html.cspNonce` (and SvelteKit's CSP nonce support), and expose the nonce with `<meta property="csp-nonce" content="…">` so ui-sdk and other runtime-injected `<style>` tags can pick it up. The Worker sets the nonce per response. See [security.md](security.md).

## File kinds

Each kind has a color token and an icon. Icons are inline SVG, 16 and 20 px, using `currentColor`. The color marks the icon and a subtle tint behind it.

| Kind         | Color token               | Icon idea            |
| ------------ | ------------------------- | -------------------- |
| `markdown`   | `--color-kind-markdown`   | Page with text lines |
| `excalidraw` | `--color-kind-excalidraw` | Pencil on a shape    |
| `drawio`     | `--color-kind-drawio`     | Connected boxes      |
| `sheet`      | `--color-kind-sheet`      | Grid                 |
| `html`       | `--color-kind-html`       | Angle brackets       |
| `file`       | `--color-kind-file`       | Plain page           |

See [file-kinds.md](file-kinds.md) for what each kind is.

## Folders

Folders are first-class ([folders.md](folders.md)). A folder icon has a color and an optional emoji.

| Token                                                                 | Use                                                                                           |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `--color-folder`                                                      | Default folder color                                                                          |
| `--color-folder-{gray,red,orange,yellow,green,teal,blue,purple,pink}` | User-chosen folder colors (`light-dark()`, AA against `--color-surface` for the icon outline) |

## Overview pages

Routes under `/design` in `web/`. They are the living documentation and the review surface for the brand.

| Route                | Shows                                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/design`            | Overview: principles, links to the pages below, the color scheme switcher                                            |
| `/design/brand`      | Logo, name, voice, the chosen direction                                                                              |
| `/design/color`      | Primitive ramps and semantic tokens, in light and dark, with contrast values                                         |
| `/design/typography` | The eight type styles as a specimen (token, size, use, live sample) and the three families                           |
| `/design/spacing`    | The seven spacing steps with their roles, radii and the nesting rule (live), shadows, motion, control and icon sizes |
| `/design/components` | Core ui-sdk components, styled, with all states                                                                      |
| `/design/kinds`      | Icons: file kind colors and icons, folder colors (with and without an emoji), and every UI glyph                     |
| `/design/patterns`   | Composed screens                                                                                                     |
| `/design/canvas`     | The canvas kit: islands, pods (incl. the vertical dock), tools, panels, sheets and window glyphs, the graph          |

## Accessibility

- **Contrast: WCAG AA.** `--color-fg` and `--color-fg-muted` on `--color-bg` and `--color-surface` reach 4.5:1. `--color-accent-text` on those backgrounds reaches 4.5:1. `--color-accent-fg` on `--color-accent` reaches 4.5:1. The color page prints the ratios, in both schemes.
- **Visible focus.** Every interactive part gets a `:focus-visible` ring using `--color-focus` (2px, with an offset). It is never removed without a replacement.
- **Reduced motion.** `@media (prefers-reduced-motion: reduce)` sets durations to near zero and disables non-essential animation.
- State is never shown by color alone. Use an icon, text or shape too.

## Brand direction

**Status: chosen — Quiet Paper** (replaces Playful). Sample: [design-language-sample.html](design-language-sample.html).

Folio is a stack of clean sheets on a warm desk. The UI is flat and calm, so the files are what you see: Excalidraw
scenes, HTML reports and diagrams bring their own color, and the chrome steps back.

| Aspect       | Choice                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Neutrals     | Warm paper grays, chroma ≤ 0.009 (hue 70–80), in light and dark                                     |
| Accent       | Sage (`--accent-*`, hue 170 in oklch, chroma ≤ 0.072)                                               |
| Content hues | File kinds and folders at chroma ≈ 0.08: distinct, never loud                                       |
| Display font | Source Serif 4, weight 600, tracking −0.01em, optical sizes (`@fontsource-variable/source-serif-4`) |
| UI font      | Geist (`@fontsource-variable/geist`)                                                                |
| Code font    | Geist Mono, variable (`@fontsource-variable/geist-mono`)                                            |
| Radius       | 8 / 4 px (`--radius` / `--radius-sm`)                                                               |
| Elevation    | Flat: hairlines; one soft `--shadow-float` for what floats over the canvas                          |
| Motion       | 120 / 200 ms, one easing; fades and slides, no spring, no press movement                            |
| Icons        | One 1.5 line, no fills; file and folder icons as tinted, outlined paper                             |
| Wordmark     | Lowercase `folio` in the display serif, weight 600                                                  |
| Logo mark    | Three stacked, rotated rounded sheets: sage on top, then markdown blue and sheet green              |

**Keeping it calm.** Viewers sit on plain `--color-surface` with no tint, and accent color is limited to small areas:
the primary button, the selection, focus and links.
