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

   | Slot | Folder | File |
   |---|---|---|
   | tl | places (home, Recent, Shared, Trash) | places |
   | tc | prompt | prompt |
   | tr | account, link status (if shared) | account, link status |
   | bl | README toggle and note | |
   | br | **the dock**, a vertical column in the corner (new folder, new document, upload); **becomes the selection's tools** when something is selected. Beside it: zoom and recentre (after the view was moved), minimised windows | the dock (edit, download, share, more; save and stop editing while editing); minimised windows beside it |

   The dock is a column so the bottom of the screen stays free for content; windows keep clear of it (the window
   area ends one column short of the right edge). Its tooltips and menus open to the left. On phones it is a row
   again, in the bottom-right corner. The save state is not an island: it is in the window's title bar.

   Scrolling a file hushes the islands; moving the pointer brings them back. Unsaved changes keep the dock visible.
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
  has no border or radius, its header is the top row, and screens show their dock in the header (a file's edit,
  download, share). ⌘K still brings the prompt up over it; a search tool in the header
  does the same.
- **Quiet chrome.** Window headers are compact: 36 px, small tools (`Tool size="sm"`: 28 px, 16 px icons), 16 px
  glyphs, label-weight titles, a hairline border, a soft shadow (a stronger one on the focused window).
- **Minimise** (`m`, or —) tucks a window into the tray beside the dock (bottom right), which exists only while
  something is minimised. Click an icon there to bring it back.
- **Focus.** `` ` `` cycles through the windows and back to the graph. Keys, the dock and the prompt's "Here" actions
  belong to the focused window; the graph's islands and keys come back when the graph has focus.
- **Remembered.** Open windows, their geometry and state, and the folder behind survive a reload.
- **Header**: glyph, title, meta (a file's save state: Saved, Unsaved changes, Saving…), the window's own tools,
  previous / next (`k` / `j`), then the window controls: minimise, maximise, close (✕ or Esc). No breadcrumb: the
  prompt already names where the window lives. A file grows out of its node when it opens.
- **Window controls** are drawn with `WindowGlyph`, not the UI glyphs: one 16 px grid, one optical size, a chunky 2 px round
  stroke, so the set reads evenly. They sit as round paper buttons on a soft tray; hover lifts a button onto its
  paper edge with a small spring (close turns a quarter and tints danger); press pushes it down 1 px.
- **Phones**: windows always fill the space between the island rows and can't be dragged; the dock still works.
- Settings → Appearance chooses whether new windows open floating or maximised.

Add a page: a component that renders `<Sheet title=…>` (the window chrome), plus a case in `lib/canvas/views.ts`.

## Kit

| Part | Job |
|---|---|
| `Stage`, `Island` | Placement: five slots (bottom right stands in a row, the rest in columns), enter and leave from their edge, `steady` survives hush |
| `Pod` | The island surface (bar, or panel; `orientation="vertical"` for the dock; accent tone for selection mode) |
| `Tool` | Icon-only control with a rich tooltip (name, shortcut, one line of help); `pressed`, `tone`, `badge`, `menu`, `href`, custom `glyph`; `size` md (islands) or sm (window headers) |
| `Panel` | A titled floating card in an island (README note) |
| `Sheet` | A window's chrome (header with `glyph`, `meta`, `actions`; move, resize, snap, minimise); `useWindow()` tells content whether it's focused or maximised |
| `WindowGlyph` | The window controls' glyphs: prev, next, min, max, restore, close, search |
| `Windows`, `wm` | The window manager: renders the windows, the snap preview and the tray of minimised windows |
| `Prompt` | The ⌘K pill that expands in place |
| `Places` | Where else to go (home, Recent, Shared, Trash) |
| `Graph`, `FolderCanvas`, `FileSheet` | The folder graph with its islands; a file as a sheet |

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
