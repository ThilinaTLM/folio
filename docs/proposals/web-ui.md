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
| Color scheme | ui-sdk `createColorScheme` |
| Icons | Lucide (`@lucide/svelte`) for UI; custom `FileIcon` / `FolderIcon` for files and folders ([design-system.md](design-system.md#file-and-folder-icons)) |
| Markdown / HTML source editing | CodeMirror 6 |
| Excalidraw | A React component, so it runs in an **isolated island**: a small React root (or Excalidraw's own embed), lazy-loaded only on excalidraw pages. The rest of the app has no React |
| draw.io | Self-hosted webapp in an iframe, using the embed protocol |
| Sheets | A small custom grid (virtualised, papaparse) |

ui-sdk is in beta, so the web package pins exact versions and keeps its own thin wrappers around the ui-sdk parts. A breaking change is then fixed in one place.

## Scope

A deliberately smaller scope than Inkwell:

- **Design system pages** (`/design`): see [design-system.md](design-system.md#overview-pages). Built first.
- **Browser** ([folders.md](folders.md#web-ui)): a folder tree with pins, folder pages (breadcrumbs, header, README), a list or grid of folders and files with kind icons, search (names and descriptions), trash, and *Shared with links*. Drag and drop for upload and move.
- **File page:** a viewer or editor for each kind ([file-kinds.md](file-kinds.md)), and a header (path, save state, share, download). Saving replaces the content (last write wins).
- **Shared view (`/s/:token`):** the same viewer, read-only for view links, with an editor for edit links. Forms render as the fill-in page. HTML is shown in a sandboxed iframe loaded from the user-content hostname.
- **Form page (owner):** a builder (questions list ⇄ YAML), plus a responses tab with a table, per-question summaries and CSV export.
- **Settings:** profile, password, API tokens (create and revoke), admin (users and invites).
- **No CLI commands in the UI.** No "copy CLI command" actions, CLI snippets or agent setup page. Every screen stands on its own for a person using the browser.

Rendered Markdown, Mermaid and KaTeX output is sanitized ([security.md](security.md)).
