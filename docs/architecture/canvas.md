# Canvas UI

The product rules of the web UI. Kit: `web/src/lib/canvas` (exports in `index.ts`, styles in
`web/src/lib/styles/canvas.css`, gallery `/design/canvas`). Screens, store API and shortcuts:
`web/src/lib/app/README.md`. Visual rules: [design-system.md](design-system.md).

## Why

A classic file manager (sidebar, top bar, header, toolbar, grid) spends most of the screen on chrome that is only
needed some of the time, and a tree view shows hierarchy as indentation rather than as a shape. Folio's users mostly
arrive at one place, look, and act. The canvas gives the whole window to content and brings controls in only while
they apply.

## Rules

- **No sidebar, no top bar, no page header.** A folder is a graph, and everything else (files, Recent, Shared links,
  Trash, Settings, Admin, Keyboard shortcuts) opens in a **window** over it. Recent, Shared links and Trash are always
  windows, never modes of the graph.
- **One permanent control: the prompt** (top centre, ⌘K or `/`): go anywhere by name or path, or run any action.
  Screens contribute actions with `registerActions` (`web/src/lib/app/palette-actions.svelte.ts`). Home is the logo,
  top left.
- **Islands only while they apply.** Every other control sits in an `Island` in one of five slots (the four corners
  and the top centre). Islands are tabs flush with the window's edges.
- **Controls are icon-only `Tool`s with rich tooltips**: name, shortcut and one line of help.
- **Context menus wherever they mean something** (right-click, long press, the context-menu key, ⇧F10). A menu holds
  the same actions as the dock and the prompt, never actions found only there, and it **offers only what you
  pointed at**. Item menus are `ActionGrid`s: icon tiles, then swatches, then labelled rows. Destructive actions are
  always labelled rows, never icons among safe ones. A built-in folder (`builtin`, [data.md](data.md)) offers no
  rename, move, copy or delete anywhere (menu, dock, prompt, shortcuts, drag), like the root; its metadata actions
  stay.
- **Action labels never end in an ellipsis** ("Move to", not "Move to…"). An ellipsis is only for progress and
  truncated text.
- **No dialogs.** Every overlay opens at the control or node that was pressed (`anchorFor` in
  `web/src/lib/app/ui.svelte.ts`). Under 760 px it becomes a card at the bottom of the screen.

  | Need                         | Pattern                                                    |
  | ---------------------------- | ---------------------------------------------------------- |
  | Small form or picker         | `Flyout`                                                   |
  | A name                       | `InlineName`, in place                                     |
  | An action that can be undone | do it, with an Undo toast                                  |
  | An action that can't         | `Confirm` at the control, Cancel focused                   |
  | Short fixed choice           | `Chips`                                                    |
  | Reference or longer content  | a window                                                   |

- **No tables in windows.** Lists use `Rows` (or a grid view). The only table-like surface is the CSV editor, because
  there the grid is the content.
- **The URL follows the focus.** It names the focused window, or the folder when the graph has focus; back and
  forward work the same way. Every signed-in URL lands on `routes/(app)/[...rest]`.
- **One layout for every file window.** On the left of the header: the name, then the mode tabs and the viewer's own
  tools (`<HeaderTools>`, `web/src/lib/app/viewers/header.svelte.ts`). On the right: Save (which is the save state), Share, More. Viewers are pure (content in,
  `onchange` out, no store) and fill the window, with no inner cards or borders.
- **One theme.** Anything that cannot read CSS variables (Mermaid, Excalidraw, draw.io, iframes) reads `scheme.dark`
  and `scheme.token(name)` from `web/src/lib/app/theme.svelte.ts`.
- **Public share pages** (`web/src/lib/app/share`) use the same viewers, rooted at the shared target. The page is the
  viewport, with a header in the island style (`PublicBar`): pods hanging from the top edge over a clear strip. On the
  left are the logo and where you are (breadcrumbs inside the share, the file's name and meta). On the right are the
  file's tools, as in a window header, then permission, expiry and a theme menu. Under the strip the viewer fills the
  rest (`data-fill-window`, edge to edge). Markdown in Read and the folder page scroll the page, under the pods.
  Markdown is a centred document at the reader's width (Narrow `--width-reading`, Medium `--width-document`, the
  default, Wide `--width-wide`, Full), remembered per browser (`doc-width.svelte.ts`). Narrow and Medium let tables,
  code and diagrams grow out to `--width-wide`. On phones the wordmark and the badges' words go, the breadcrumbs
  become one back button, and several tools drop to a pod of their own. View links are read-only, and edit links get
  the tools their permission allows ([security.md](security.md)).

## Design

- **Window manager** (`wm.svelte.ts`): several windows at once (one per file, one Settings window), with move, resize,
  snap, maximise and minimise. Open windows and their geometry persist in `localStorage` (`folio-windows`); windows
  that no longer resolve are dropped on load. Windows open at a size for their content (`WinSize`: `reading`, `wide`,
  `list`), assigned in `views.ts`.
- **File viewers** (`web/src/lib/app/viewers`, chosen by kind in `FileSheet.svelte` and `share/PublicFile.svelte`).
  Heavy engines load lazily, so only that kind pays. Files keep their bytes: no viewer reformats on save.
  - Markdown: Read, Live (CodeMirror with the syntax hidden off the caret line; the default for `e`) and Source. A
    rich-text editor would rewrite the Markdown on save (principle 4), so there is none.
  - Sheets (`.csv`, `.tsv`): RevoGrid. Row 1 is frozen, sort and filter are views ("Apply sort" is an edit), undo is
    per session.
  - Other files: images (zoom and pan, our own), PDF (PDF.js, our header tools), text and code (read-only
    CodeMirror), video, audio.
  - Excalidraw and draw.io use their own editors.
- **Adding a page:** a component in `web/src/lib/app/pages/` that renders `<Sheet title=…>`, plus a case in
  `web/src/lib/canvas/views.ts`.
- **The graph** (layouts in `graph.ts`, tested in `graph.test.ts`; drawn by `Graph.svelte`): radial by default, tree
  as an option. Placement is collision-checked. Large folders show a "+N more" node.
- **Showcase:** every screen and state runs live on `/design/screens`: the real app in frames, on fixture data, with
  writes refused. A new screen, island, menu or popup gets a scene in `web/src/lib/design/screens.ts`
  (`web/src/lib/design/showcase/README.md`).

## Change risk

The UI is the easiest area to change: no persisted data except window layout in `localStorage` (a format change
should tolerate or drop old entries). Run `pnpm --filter web test` for graph layout changes, and check
`/design/screens` for anything visual.
