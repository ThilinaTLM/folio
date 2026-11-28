# Web UI

Part of the [Folio proposals](README.md). Styling: [design-system.md](design-system.md).

## Stack

| Concern | Choice |
|---|---|
| Framework | SvelteKit (Svelte 5), TypeScript |
| Build | `adapter-static` in SPA mode (fallback `index.html`), served by the Worker's `ASSETS` binding |
| Headless components | ui-sdk (`@ui-sdk/svelte`, `@ui-sdk/core`, `0.1.0-beta.17`, <https://ui-sdk.dev>) |
| Styling | Plain CSS driven by design tokens as CSS custom properties. No Tailwind, no shadcn |
| Fonts | Self-hosted with `@fontsource` packages. No third-party font CDN (CSP) |
| Data | One reactive tree store (Svelte 5 runes): server snapshot + pending ops, optimistic writes, IndexedDB snapshot, in-memory content LRU ([architecture.md](architecture.md#client-cache-and-optimistic-writes)). The mock store (`#lib/mock`) has the same read/write interface, so swapping it for the real one does not touch components |
| Color scheme | ui-sdk `createColorScheme` |
| Icons | All custom: UI glyphs in `lib/icons` (rendered by `Icon`), `FileIcon` / `FolderIcon` for files and folders ([design-system.md](design-system.md#ui-icons)) |
| Markdown / HTML source editing | CodeMirror 6 |
| Excalidraw | A React component, so it runs in an **isolated island**: a small React root (or Excalidraw's own embed), lazy-loaded only on excalidraw pages. The rest of the app has no React |
| draw.io | Self-hosted webapp in an iframe, using the embed protocol |
| Sheets | A small custom grid (virtualised, papaparse) |

ui-sdk is in beta, so the web package pins exact versions and keeps its own thin wrappers around the ui-sdk parts. A breaking change is then fixed in one place.

## Scope

A deliberately smaller scope than Inkwell:

- **Design system pages** (`/design`): see [design-system.md](design-system.md#overview-pages). Built first.
- **Browser** ([folders.md](folders.md#web-ui), [canvas.md](canvas.md)): the folder graph with pins, README, kind icons, search (names and descriptions), and Recent, *Shared links* and Trash sheets. Drag and drop for upload and move, and context menus on everything that has actions.
- **File page:** a viewer or editor for each kind ([file-kinds.md](file-kinds.md)), and a header (path, save state, share, download). Saving replaces the content (last write wins).
- **Shared view (`/s/:token`):** the same viewer, read-only for view links, with an editor for edit links. HTML is shown in a sandboxed iframe loaded from the user-content hostname.
- **Settings:** profile, password, appearance, admin (users and invites).
- **No tables in sheets.** Lists of things use list or grid views ([canvas.md](canvas.md#principles)).

Rendered Markdown, Mermaid and KaTeX output is sanitized ([security.md](security.md)).
