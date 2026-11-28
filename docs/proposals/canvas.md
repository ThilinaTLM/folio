# Canvas: a chrome-less, graph-first interface

Status: **the app.** The classic layout (sidebar, top bar, folder grid and list pages) is gone. Kit: `web/src/lib/canvas`
(exported from `index.ts`), styles `web/src/lib/styles/canvas.css`, gallery `/design/canvas`. Routes: `routes/(app)`.

## Why

The classic layout (sidebar, top bar, header, toolbar, grid) is the layout of every file manager. It spends most of
the screen on chrome that's only needed some of the time, and the tree view shows hierarchy as indentation, not as
the shape it is. Folio's users are people publishing to folders. They mostly arrive at one place, look,
and act. The canvas gives the whole window to content and brings controls in only when they apply.

## Principles

1. **The content is the page.** No sidebar, no top bar, no page header. A folder is a graph, a file is a sheet.
2. **One permanent control: the prompt.** A pill at the top centre names where you are. ⌘K, `/` or a click expands
   it in place into the command palette: go anywhere by name or path, or run any action. Screens contribute actions
   with `registerActions`.
3. **Islands, only when needed.** Every other control floats in an island in one of five slots, and exists only
   while it applies:

   | Slot | Folder                                                                                                                                                                                                                     | File                                                                                                                                                       |
   | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | tl   | places (home, Recent, Shared, Trash)                                                                                                                                                                                       | places                                                                                                                                                     |
   | tc   | prompt                                                                                                                                                                                                                     | prompt                                                                                                                                                     |
   | tr   | account, link status (if shared)                                                                                                                                                                                           | account, link status                                                                                                                                       |
   | bl   | README toggle and note                                                                                                                                                                                                     |                                                                                                                                                            |
   | br   | **the dock**, a vertical column in the corner (new folder, new document, upload); **becomes the selection's tools** when something is selected. Beside it: zoom and recentre (after the view was moved), minimised windows | minimised windows (a file's tools are in its window header; on phones they are the dock: edit, download, share, more; save and stop editing while editing) |

   The dock is a column so the bottom of the screen stays free for content; windows keep clear of it (the window
   area ends one column short of the right edge). Its tooltips and menus open to the left. On phones it is a row
   again, in the bottom-right corner. A file has no dock on wider screens: its tools (with the save state) are in its window's
   title bar, so every open file carries its own.

   Scrolling a file hushes the islands; moving the pointer brings them back. Unsaved changes keep the dock visible (phones).

4. **Icons first, rich tooltips.** Controls are icon-only. Their tooltips are small cards: name, shortcut, and one
   line of help ("Replaces the file for everyone", "Anyone with the link can view"). Tooltips open away from their island's
   edge. Node tooltips show kind, size, who changed it last, description and link status.
5. **Purpose-built primitives** instead of generic components: `Pod` (island surface), `Tool` (icon control with a
   rich tooltip, optionally a menu), `Island` (placement), the graph node, the count bubble, the ghost "new" node.
6. **Context menus wherever they mean something.** Right-click (or long press on touch, or the context-menu key /
   ⇧F10) opens the actions for what is under the pointer: graph nodes (open, rename, move, pin, share, download,
   trash), the graph background (new, upload, paste), a selection (its dock tools), items in sheet lists and grids,
   the window header (minimise, maximise, snap, close), dock tools and minimised windows. The menu holds the same
   actions as the dock and the prompt, never ones found only there. Built on the ui-sdk `Menu` in context mode.
   **Item menus are action grids** (`ActionGrid`): a caption with the target ("gamma.md", "3 items"), tiles (icon over
   a short label) for the frequent safe actions, a row of colour swatches for a folder, and the destructive or
   secondary actions as rows at the bottom: danger is never a tile. The same grid opens from right-click and from a
   window's More, so both show the same thing. Entries opt in with `group: 'tiles' | 'swatches' | 'rows'` on
   `MenuEntry`; ungrouped menus (Account, row menus) stay plain lists. Shortcuts and hints live in tile tooltips.
   On the folder canvas the context menu **replaces** the "more" (…) tool: an item's share, rename, move, copy,
   pin, color, copy path and trash live in its menu, and the folder's own (with new, upload and share) is on the
   background and the focus node. The dock keeps only creation; there is no share button in it.
7. **No tables in sheets.** Sheets that list things (Recent, Shared links, Trash, Admin) use a
   **list** or a **grid** view, with a toggle where both make sense. The only table-like surface is the CSV sheet
   editor, because there the grid is the content.

## Windows

Everything that isn't the folder graph opens in a **window** over it: files, Recent, Shared links, Trash, Settings,
Admin. Recent, Shared links and Trash are always sheets, not modes of the graph. It works like a small floating window manager (`lib/canvas/wm.svelte.ts`):

- **Several at once.** Opening a file adds a window; opening something already open focuses it. Each URL maps to a
  window key: one per file and one Settings window for every `/settings/*` section.
- **The URL follows the focus.** It names the focused window, or the folder when the graph has focus (click the
  graph). Navigating to a URL opens or focuses its window. Back and forward work the same way.
- **Move and resize.** Drag the header; drag any edge or corner. Click anywhere in a window to bring it forward.
- **Snap.** Drag to the left or right screen edge for a half, to the top to maximise (a dashed preview shows where it
  lands). Double-click the header or press `f` to maximise or restore; `alt+←` / `alt+→` snap. Dragging a snapped
  window tears it off at its floating size. Snapped and maximised windows stay between the island rows.
- **Maximise takes the whole viewport.** While the focused window is maximised the islands step aside: the window
  has no border or radius, its header is the top row. ⌘K still brings the prompt up over it; a search tool in the header
  does the same.
- **Quiet chrome.** Window headers are compact: 36 px, small tools (`Tool size="sm"`: 28 px, 16 px icons), 16 px
  glyphs, label-weight titles, a hairline border, a soft shadow (a stronger one on the focused window).
- **Minimise** (`m`, or —) tucks a window into the tray beside the dock (bottom right), which exists only while
  something is minimised. Click an icon there to bring it back.
- **Focus.** `` ` `` cycles through the windows and back to the graph. Keys, the dock and the prompt's "Here" actions
  belong to the focused window; the graph's islands and keys come back when the graph has focus.
- **Remembered.** Open windows, their geometry and state, and the folder behind survive a reload.
- **Header**: glyph · title (click it on a focused window, or F2, to rename in place) · _lead_ · then at the right:
  the window's own actions, previous / next (`k` / `j`), the window controls (minimise, maximise, close: ✕ or Esc).
  Below 520 px the lead drops to a second row so the controls stay put. No breadcrumb: the prompt already names where
  the window lives. A file grows out of its node when it opens.
- **One layout for every file.** The left says _what you're looking at and how_; the right says _what you can do_:
  - **Lead**: the mode tray (Preview · Split · Source for Markdown and HTML, View · Edit for sheets and drawings),
    then the viewer's own tools in their own tray: an HTML page's Desktop · Tablet · Mobile and a sandbox shield
    (its explanation in the tooltip), a sheet's add / remove row and column while editing. A viewer contributes them
    with `<HeaderTools {tools}/>`; the host (`FileSheet`, the public share page) renders them in the header, the phone
    dock or a page bar. `e` toggles between the preview and the last edit mode. Leaving for the preview with unsaved
    changes keeps the draft (the preview shows it); discard it from More.
  - **Right**: Save (only while there is a draft), Share, More (download, rename, move, copy, pin, copy path, trash).
  - **Save** _is_ the save state: quiet when there is nothing to save, a warning dot for unsaved changes, a spinner
    while saving, a check for a beat after, danger with a dot when it failed (click to retry; the reason is in the
    tooltip). No text label.
  - Nothing in a header is filled with the accent; the current choice in a tray is a raised paper button.
- **Flush bodies.** Viewers fill the window: no inner cards, borders, stages or height caps. Source editors run edge
  to edge with the preview behind a hairline; images, video and PDF sit centred on a calm surface; a sheet's selection
  readout is a slim status line at the bottom. Only a Markdown document you are reading keeps the reading measure.
- **One theme.** Everything follows Folio's light / dark live. Anything that can't read CSS variables (Mermaid,
  Excalidraw, draw.io, iframes) reads `scheme.dark` / `scheme.token(name)` from `lib/app/theme.svelte.ts`; drawings
  sit on Folio's surface, not their own black or white. HTML pages get the app's `color-scheme` as a hint, so pages
  that support dark go dark (a page served from its own URL that sets no colours stays white: the browser decides).
- **Window controls** are drawn with `WindowGlyph`, not the UI glyphs: one 16 px grid, one optical size, a chunky 2 px round
  stroke, so the set reads evenly. They sit as round paper buttons on a soft tray; hover lifts a button onto its
  paper edge with a small spring (close turns a quarter and tints danger); press pushes it down 1 px.
- **Phones**: windows always fill the space between the island rows and can't be dragged; the dock still works.
- Settings → Appearance chooses whether new windows open floating or maximised.

Add a page: a component that renders `<Sheet title=…>` (the window chrome), plus a case in `lib/canvas/views.ts`.

## Overlays: no dialogs

Nothing opens in the middle of the screen, detached from what you did. Everything about an item opens **at the
control or node that was pressed**: pass the element, or let `anchorFor(item)` find the control just pressed, the
item's node, or the pointer (top centre under the prompt when there's nothing to point at). Under 760 px an overlay
becomes a card at the bottom of the screen.

| Need                           | Pattern                                                                                           | Used by                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| A small form or picker         | `Flyout`: an anchored card in the island surface                                                  | Share, Move / Copy to, Admin invite, public new folder          |
| A name                         | `InlineName` in place, same font as the label; Enter commits, Esc cancels, errors as a small note | New folder (the ghost node), rename (node, window title)        |
| An action that can't be undone | `Confirm`: one line of consequence, quiet Cancel (focused), danger-tinted confirm, at the control | Delete forever, empty trash, revoke, remove user, discard draft |
| An action that can be undone   | Just do it, with an Undo toast                                                                    | Move to trash, move                                             |
| A short fixed choice           | `Chips`: the chosen chip is raised, not coloured                                                  | Permission, expiry, filters                                     |
| Reference or longer content    | A window                                                                                          | Keyboard shortcuts (`?`, `/shortcuts`), Settings                |

## Kit

| Part                                       | Job                                                                                                                                                                                                                          |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Stage`, `Island`                          | Placement: five slots (bottom right stands in a row, the rest in columns), enter and leave from their edge, `steady` survives hush                                                                                           |
| `Pod`                                      | The island surface (bar, or panel; `orientation="vertical"` for the dock; accent tone for selection mode)                                                                                                                    |
| `Tool`                                     | Icon-only control with a rich tooltip (name, shortcut, one line of help); `pressed`, `tone`, `badge`, `menu`, `href`, custom `glyph`; `size` md (islands) or sm (window headers)                                             |
| `Panel`                                    | A titled floating card in an island (README note)                                                                                                                                                                            |
| `Sheet`                                    | A window's chrome (header with `glyph`, `lead`, `meta`, `actions`; `onrename` + `bind:renaming` for an editable title; `flush`; move, resize, snap, minimise); `useWindow()` tells content whether it's focused or maximised |
| `Tray`, `HeaderTools`                      | A soft tray of sm `Tool`s (mode switch, a viewer's tools); how a viewer puts its tools in its host's header                                                                                                                  |
| `ActionGrid`                               | Item menus: tiles, swatches, rows; rendered automatically for grouped `MenuEntry`s                                                                                                                                           |
| `Flyout`, `Confirm`, `InlineName`, `Chips` | The overlay patterns above                                                                                                                                                                                                   |
| `WindowGlyph`                              | The window controls' glyphs: prev, next, min, max, restore, close, search                                                                                                                                                    |
| `Windows`, `wm`                            | The window manager: renders the windows, the snap preview and the tray of minimised windows                                                                                                                                  |
| `Prompt`                                   | The ⌘K pill that expands in place                                                                                                                                                                                            |
| `Places`                                   | Where else to go (home, Recent, Shared, Trash)                                                                                                                                                                               |
| `Graph`, `FolderCanvas`, `FileSheet`       | The folder graph with its islands; a file as a sheet                                                                                                                                                                         |

## The folder graph

- The folder you're in is the **focus** node. Its ancestors run in a line to the left (the breadcrumb, drawn).
  Up to three sibling folders on each side hang off the parent with dashed edges, so you can step sideways.
  Children fan out to the right, edges in the folder's colour.
- **Travel**: click a folder node. Columns are depths from the root, so surviving nodes keep their place and only
  the camera glides. Folder ↔ file morphs the node into the sheet (a view transition).
- **Peek**: a child folder's count bubble expands its children one column further, without travelling.
- **Select**: ⇧ or ⌘ click, space, ⌘A. The dock turns into the selection's tools (count, move, pin,
  download, trash, clear); right-click a selected node for the rest, applied to the whole selection.
- **Keyboard**: ← parent, → expand or first child, ↑ ↓ along the column, enter open, space select, F2 rename,
  backspace up a level, 0 recentre, = and - zoom, r README.
- **Camera**: the wheel (or a pinch) zooms around the pointer; drag the background to pan, Shift + wheel pans vertically, sideways swipes pan horizontally. The view re-frames on arrival:
  the parent, the focus and everything to its right, plus ancestors while they fit.

- **Large folders.** One column of 36 px nodes reads well up to about 40 children. Beyond that, the children wrap
  into a grid cluster under one edge.
- **Drag and drop.** Drag nodes (or a selection) onto a folder node to move them (`dnd.svelte.ts`). Drop files from
  the desktop on the canvas to upload into the focused folder, or on a folder node to upload there.
- **Touch.** Pinch zooms, drag pans, and a long press selects the node and opens its context menu.
- **Public share pages** use the same canvas, read-only, rooted at the shared folder. Edit shares get the tools
  their permission allows ([security.md](security.md#share-links)).
