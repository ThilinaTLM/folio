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
2. **One permanent control: the prompt.** A search field hanging from the middle of the top edge ("Search or jump
   to", ⌘K). ⌘K, `/` or a click opens the command palette under it, centred: go anywhere by name or path, or run any
   action. Home is the logo and the name, top left.
   Screens contribute actions with `registerActions`.
3. **Islands, only when needed.** Every other control sits in an island in one of five slots (the corners and the top centre), and exists only
   while it applies. Islands are **tabs on the window's edges**: flush with the edges they touch (no border, square
   corners there) and rounded only on the corners that face the canvas. No margin, no shadow.

   | Slot | Folder                                                                                                                                                                                                                      | File                                                                                            |
   | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
   | tl   | home (the logo and the name); tc: the prompt                                                                                                                                                                                | home; the prompt                                                                                |
   | tr   | places (Recent, Shared, Trash), admin and account; link status below (if shared)                                                                                                                                            | places and account, link status                                                                 |
   | bl   | **the dock**, in the corner: the parent folder (creating is the + node and the background menu); **becomes the selection's tools** when something is selected. Beside it, along the bottom edge: the README toggle and note | (phones only) the file's dock: edit, download, share, more; save and stop editing while editing |
   | br   | zoom and recentre (after the view was moved), minimised windows                                                                                                                                                             | minimised windows (a file's tools are in its window header)                                     |

   Islands in `tl` and `tr` stack down the side edge; islands in `bl` and `br` run along the bottom edge from the
   corner. The dock is a column so the bottom of the screen stays free for content; windows keep clear of it (the
   window area starts one column in from the left edge). Its tooltips and menus open to the right. On phones it is a
   row again, in the bottom-left corner. A file has no dock on wider screens: its tools (with the save state) are in
   its window's title bar, so every open file carries its own.

   Scrolling a file hushes the islands; moving the pointer brings them back. Unsaved changes keep the dock visible (phones).

4. **Icons first, rich tooltips.** Controls are icon-only. Their tooltips are small cards: name, shortcut, and one
   line of help ("Replaces the file for everyone", "Anyone with the link can view"). Tooltips open away from their island's
   edge. Node tooltips show kind, size, who changed it last, description and link status.
5. **Purpose-built primitives** instead of generic components: `Pod` (island surface), `Tool` (icon control with a
   rich tooltip, optionally a menu), `Island` (placement), the graph node, the count bubble, the ghost "new" node.
6. **Context menus wherever they mean something.** Right-click (or long press on touch, or the context-menu key /
   ⇧F10) opens the actions for what is under the pointer: graph nodes (open, rename, move, pin, share, download,
   trash), the graph background (only New), a selection (its dock tools), items in sheet lists and grids,
   the window header (minimise, maximise, snap, close), dock tools and minimised windows. The menu holds the same
   actions as the dock and the prompt, never ones found only there. Built on the ui-sdk `Menu` in context mode.
   **A menu only offers what you pointed at**: an item's actions (and a folder's colours) appear only when you
   right-clicked that item or opened its own More; the empty canvas offers New and nothing about the folder.
   **Item menus are action grids** (`ActionGrid`): sections of **icon-only buttons**, each titled with its group ("File", "Folder",
   "3 items", "New", "Colour"), with the highlighted button's name and shortcut shown at the right of its section's
   title, so no tooltips are needed. New has one button per thing you can make: a folder, a file of each kind
   (Markdown, CSV, HTML, Excalidraw, draw.io), each named by its file type, drawn as its kind icon, and upload. A folder's colour swatches
   follow its actions; the destructive or secondary actions come last as labelled rows: danger is never an icon among
   safe ones. The same grid opens from right-click and from a window's More. Entries opt in with
   `group: 'tiles' | 'swatches' | 'rows'` on `MenuEntry` (`art` draws a folder or file kind instead of `icon`);
   ungrouped menus (Account, row menus) stay plain lists.
   **Action labels never end in an ellipsis**: "Move to", "Copy to", "Rename", not "Move to…". The ellipsis is
   only for progress ("Saving…") and truncated text.
   **The window title bar keeps what is done often**: the mode switch, save (while editing), share, then More (⋯)
   and minimise / maximise / close. More holds the rest: the page's own actions, then a Window section (previous /
   next, snap left / right).
   On the folder canvas the context menu **replaces** the "more" (…) tool: an item's share, rename, move, copy,
   pin, colour, copy path and trash live in its menu, and the folder's own (with New) is on the focus node. The
   dock has no create or share buttons: the + node and the menus do that.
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
- **Minimise** (`m`, or —) tucks a window into the tray (bottom right), which exists only while
  something is minimised. Click an icon there to bring it back.
- **Focus.** `` ` `` cycles through the windows and back to the graph. Keys, the dock and the prompt's "Here" actions
  belong to the focused window; the graph's islands and keys come back when the graph has focus.
- **Remembered.** Open windows, their geometry and state, and the folder behind survive a reload.
- **Header**: glyph · title (click it on a focused window, or F2, to rename in place) · _lead_ · then at the right:
  the window's own actions, previous / next (`k` / `j`), the window controls (minimise, maximise, close: ✕ or Esc).
  Below 520 px the lead drops to a second row so the controls stay put. No breadcrumb: the prompt already names where
  the window lives. A file grows out of its node when it opens.
- **One layout for every file.** The left says _what you're looking at and how_; the right says _what you can do_:
  - **Lead**, right after the name: the mode tabs (Preview · Split · Source for Markdown and HTML, View · Edit for sheets and drawings),
    then the viewer's own tools in their own tray: an HTML page's Desktop · Tablet · Mobile and a sandbox shield
    (its explanation in the tooltip), a sheet's add / remove row and column while editing. A viewer contributes them
    with `<HeaderTools {tools}/>`; the host (`FileSheet`, the public share page) renders them in the header, the phone
    dock or a page bar. `e` toggles between the preview and the last edit mode. Leaving for the preview with unsaved
    changes keeps the draft (the preview shows it); discard it from More.
  - **Right**: Save (only while there is a draft), Share, More (download, rename, move, copy, pin, copy path, trash).
  - **Save** _is_ the save state: quiet when there is nothing to save, a warning dot for unsaved changes, a spinner
    while saving, a check for a beat after, danger with a dot when it failed (click to retry; the reason is in the
    tooltip). No text label.
  - Nothing in a header is filled with the accent; the current tab is in full ink with a short accent line on the
    header's bottom edge.
- **Flush bodies.** Viewers fill the window: no inner cards, borders, stages or height caps. Source editors run edge
  to edge with the preview behind a hairline; images, video and PDF sit centred on a calm surface; a sheet's selection
  readout is a slim status line at the bottom. Only a Markdown document you are reading keeps the reading measure.
- **One theme.** Everything follows Folio's light / dark live. Anything that can't read CSS variables (Mermaid,
  Excalidraw, draw.io, iframes) reads `scheme.dark` / `scheme.token(name)` from `lib/app/theme.svelte.ts`; drawings
  sit on Folio's surface, not their own black or white. HTML pages get the app's `color-scheme` as a hint, so pages
  that support dark go dark (a page served from its own URL that sets no colours stays white: the browser decides).
- **Window controls** are drawn with `WindowGlyph`, not the UI glyphs: one 16 px grid, one optical size, the same 1.5
  round line as the UI glyphs, so the set reads evenly. They sit as quiet buttons after a hairline; hover fills a button
  (close tints danger). Nothing moves.
- **Phones**: windows always fill the space between the island rows and can't be dragged; the dock still works.
- Settings → Appearance chooses whether new windows open floating or maximised.

Add a page: a component that renders `<Sheet title=…>` (the window chrome), plus a case in `lib/canvas/views.ts`.

## Overlays: no dialogs

Nothing opens in the middle of the screen, detached from what you did. Everything about an item opens **at the
control or node that was pressed**: pass the element, or let `anchorFor(item)` find the control just pressed, the
item's node, or the pointer (top centre when there's nothing to point at). Under 760 px an overlay
becomes a card at the bottom of the screen.

| Need                           | Pattern                                                                                           | Used by                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| A small form or picker         | `Flyout`: an anchored card in the island surface                                                  | Share, Move / Copy to, Admin invite, public new folder          |
| A name                         | `InlineName` in place, same font as the label; Enter commits, Esc cancels, errors as a small note | New folder (the ghost node), rename (node, window title)        |
| An action that can't be undone | `Confirm`: one line of consequence, quiet Cancel (focused), danger-tinted confirm, at the control | Delete forever, empty trash, revoke, remove user, discard draft |
| An action that can be undone   | Just do it, with an Undo toast                                                                    | Move to trash, move                                             |
| A short fixed choice           | `Chips`: a segmented control, one hairline track, the chosen segment filled (not coloured)        | Permission, expiry, filters                                     |
| Reference or longer content    | A window                                                                                          | Keyboard shortcuts (`?`, `/shortcuts`), Settings                |

Windows open at a size for what they hold (`WinSize` in `wm.svelte.ts`): `reading` (820 px) for a document, `wide` for
sheets, drawings and editors, `list` (720 × at most 560 px) for lists and short forms: Recent, Trash, Shared links,
Admin, Settings, Keyboard shortcuts.

## Kit

| Part                                       | Job                                                                                                                                                                                                                          |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Stage`, `Island`                          | Placement: four corner slots, islands as edge tabs (bl and br run along the bottom, tl and tr down the sides), enter and leave from their edge, `steady` survives hush                                                       |
| `Pod`                                      | The island surface (bar, or panel; `orientation="vertical"` for the dock; accent tone for selection mode)                                                                                                                    |
| `Tool`                                     | Icon-only control with a rich tooltip (name, shortcut, one line of help); `pressed`, `tone`, `badge`, `menu`, `href`, custom `glyph`; `size` md (islands) or sm (window headers)                                             |
| `Sheet`                                    | A window's chrome (header with `glyph`, `lead`, `meta`, `actions`; `onrename` + `bind:renaming` for an editable title; `flush`; move, resize, snap, minimise); `useWindow()` tells content whether it's focused or maximised |
| `Tray`, `HeaderTools`                      | Header tabs of sm `Tool`s (mode switch, a viewer's tools), the current one underlined; how a viewer puts its tools in its host's header                                                                                      |
| `ActionGrid`                               | Item menus: tiles, swatches, rows; rendered automatically for grouped `MenuEntry`s                                                                                                                                           |
| `Flyout`, `Confirm`, `InlineName`, `Chips` | The overlay patterns above                                                                                                                                                                                                   |
| `Rows`, `Row`                              | Lists on pages (Recent, Trash, Shared links, Admin), never tables: one 36 px line of icon, name, quiet meta and a right-aligned aside; icon tools show on hover; a row's `menu` is its ⋯ and its right-click menu            |
| `WindowGlyph`                              | The window controls' glyphs: prev, next, min, max, restore, close, search                                                                                                                                                    |
| `Windows`, `wm`                            | The window manager: renders the windows, the snap preview and the tray of minimised windows                                                                                                                                  |
| `Prompt`                                   | The ⌘K pill that expands in place                                                                                                                                                                                            |
| `Places`                                   | Where else to go (home, Recent, Shared, Trash)                                                                                                                                                                               |
| `Graph`, `FolderCanvas`, `FileSheet`       | The folder graph with its islands; a file as a sheet                                                                                                                                                                         |

## The folder graph

Layouts and routing live in `lib/canvas/graph.ts` (tested in `graph.test.ts`); `Graph.svelte` draws them.

- **Nodes are tiles.** Every item is an icon tile, folders rounded squares and files circles, with its name in up to
  two lines under it (beside it in the tree). The focus has a bigger tile ringed in its folder's colour. Pinned and
  shared show as small badges on the tile's corner; a folder's count bubble sits on its outer upper corner.
- **Radial (the default).** The focus sits in the middle and its children ring it clockwise from the top left. Past
  eight items, folders and pinned items take the inner ring and files an outer one; a ring that runs out of room
  grows, then spills into the next. Few items get a short arc on the right; many wrap all the way round. The parent
  sits left of the centre with up to two sibling folders stacked over and under it (dashed), and the rest of the path
  runs on to the left. Placement is collision-checked, so nothing overlaps however the rings fill. An outer slot
  slides a little to where the centre can see it, which staggers outer rings into the gaps of the inner one.
- **Tree.** Columns are depths from the root: ancestors in a line on the left, up to three siblings over and under
  the focus, children to the right. `l`, the View pod (bottom right) or the prompt switches; the choice is remembered.
- **Links are curves**, in the folder's colour. Side by side they leave and enter level, like a mind map; stacked,
  they leave from the top or bottom. Each picks, from a handful of bows, the one that passes behind the fewest
  nodes, weighed against how far it bends. Names sit on the canvas colour, so a link that does pass behind one
  doesn't cut through the text. Links to an outer ring are drawn quieter.
- **Hover** a node and its path to the centre lights up; the rest steps back.
- **Travel**: click a folder node. The nodes glide to their new places (the clicked folder to the centre) and the
  camera follows. Folder ↔ file morphs the node into the sheet (a view transition).
- **Peek**: a child folder's count bubble shows its children without travelling: a fan on the folder's far side
  (radial) or one column further (tree).
- **Select**: ⇧ or ⌘ click, space, ⌘A. The dock turns into the selection's tools (count, move, pin,
  download, trash, clear); right-click a selected node for the rest, applied to the whole selection.
- **Drag and drop.** Drag a node, or the selection, onto any folder on the graph: the path, a sibling, a peeked or a
  child folder. The target lights up with its path and a chip under the pointer names it ("Move into research").
  Holding over a closed folder peeks into it; near the window's edge the view scrolls; Esc cancels. The toast's Undo
  and ⌘Z put things back (⌘Z takes back the last move or trash). Drop files from the desktop on the canvas to upload
  into the focused folder.
- **Large folders.** A folder shows 59 items and a "+N more" node; a peek shows 23. Opening "more" shows the rest.
- **Keyboard**: ← parent, → expand or first child, ↑ ↓ along the column (around the ring), enter open, space select,
  F2 rename, backspace up a level, 0 recentre, = and - zoom, l layout, r README.
- **Camera**: the wheel (or a pinch) zooms around the pointer; drag the background to pan, Shift + wheel pans
  vertically, sideways swipes pan horizontally. The view re-frames on arrival and on a layout switch: radial frames
  the focus with its rings, peeks and parent (centred on the focus when that doesn't fit); the tree frames the parent,
  the focus and everything to its right, plus ancestors while they fit.
- **Touch.** Pinch zooms, drag pans, and a long press selects the node and opens its context menu.
- **Public share pages** use the same canvas, read-only, rooted at the shared folder. Edit shares get the tools
  their permission allows ([security.md](security.md#share-links)).
