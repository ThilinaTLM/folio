# Canvas: a chrome-less, graph-first interface

Status: **the app.** The classic layout (sidebar, top bar, grid and list views) is gone. Kit: `web/src/lib/canvas`
(exported from `index.ts`), styles `web/src/lib/styles/canvas.css`, gallery `/design/canvas`. Routes: `routes/(app)`.

## Why

The classic layout (sidebar, top bar, header, toolbar, grid) is the layout of every file manager. It spends most of
the screen on chrome that's only needed some of the time, and the tree view shows hierarchy as indentation, not as
the shape it is. Folio's users are people and agents publishing to folders. They mostly arrive at one place, look,
and act. The canvas gives the whole window to content and brings controls in only when they apply.

## Principles

1. **The content is the page.** No sidebar, no top bar, no page header. A folder is a graph, a file is a sheet.
2. **One permanent control: the prompt.** A pill at the top centre names where you are. ⌘K, `/` or a click expands
   it in place into the command palette: go anywhere by name or path, or run any action. Screens contribute actions
   with `registerActions`.
3. **Islands, only when needed.** Every other control floats in an island in one of six slots, and exists only
   while it applies:

   | Slot | Folder | File |
   |---|---|---|
   | tl | home | home, trail (folder icons, names in tooltips) |
   | tc | prompt | prompt |
   | tr | account, link status (if shared) | account, link status, comments panel |
   | bl | README toggle and note, agent activity (an agent changed something today) | version and save state |
   | bc | dock (new, upload, share, CLI, more); **becomes the selection's tools** when something is selected | dock (edit, comment, comments, history, download, share, more); save and discard while editing |
   | br | zoom and recentre (after the view was moved) | |

   Scrolling a file hushes the islands; moving the pointer brings them back. Unsaved changes keep the dock visible.
4. **Icons first, rich tooltips.** Controls are icon-only. Their tooltips are small cards: name, shortcut, and one
   line of help ("Saves as a new version", "folio pull /projects/acme"). Tooltips open away from their island's
   edge. Node tooltips show kind, size, who changed it last (with the agent badge), description and link status.
5. **Purpose-built primitives** instead of generic components: `Pod` (island surface), `Tool` (icon control with a
   rich tooltip, optionally a menu), `Island` (placement), the graph node, the count bubble, the ghost "new" node.

## Windows

Everything that isn't the folder graph opens in a **window** over it: files, Recent, Shared links, Trash, Settings,
Admin, the form builder and responses. It works like a small floating window manager (`lib/canvas/wm.svelte.ts`):

- **Several at once.** Opening a file adds a window; opening something already open focuses it. Each URL maps to a
  window key: one per file, one Settings window for every `/settings/*` section, one per form mode.
- **The URL follows the focus.** It names the focused window, or the folder when the graph has focus (click the
  graph). Navigating to a URL opens or focuses its window. Back and forward work the same way.
- **Move and resize.** Drag the header; drag any edge or corner. Click anywhere in a window to bring it forward.
- **Snap.** Drag to the left or right screen edge for a half, to the top to maximise (a dashed preview shows where it
  lands). Double-click the header or press `f` to maximise or restore; `alt+←` / `alt+→` snap. Dragging a snapped
  window tears it off at its floating size. Snapped and maximised windows stay between the island rows.
- **Maximise takes the whole viewport.** While the focused window is maximised the islands step aside: the window
  has no border or radius, its header is the top row, and screens show their dock in the header (a file's edit,
  comment, history, download, share and version). ⌘K still brings the prompt up over it; a search tool in the header
  does the same.
- **Quiet chrome.** Window headers are compact: 36 px, small tools (`Tool size="sm"`: 28 px, 16 px icons), 16 px
  glyphs and trail icons, label-weight titles, a hairline border, a soft shadow (a stronger one on the focused window).
- **Minimise** (`m`, or —) sends a window to the dock island (bottom right), which exists only while something is
  minimised. Click an icon there to restore it.
- **Focus.** `` ` `` cycles through the windows and back to the graph. Keys, the dock and the prompt's "Here" actions
  belong to the focused window; the graph's islands and keys come back when the graph has focus.
- **Remembered.** Open windows, their geometry and state, and the folder behind survive a reload.
- **Header**: lead (a `Trail`), glyph, title, the window's own tools, previous / next (`k` / `j`), minimise,
  maximise, close (✕ or Esc). A file grows out of its node when it opens.
- **Aside**: a side column inside the window (comments). Phones stack it under the content.
- **Phones**: windows always fill the space between the island rows and can't be dragged; the dock still works.
- Settings → Appearance chooses whether new windows open floating or maximised. Form builder and responses open
  maximised.

Add a page: a component that renders `<Sheet title=…>` (the window chrome), plus a case in `lib/canvas/views.ts`.

## Kit

| Part | Job |
|---|---|
| `Stage`, `Island` | Placement: six slots, enter and leave from their edge, `steady` survives hush |
| `Pod` | The island surface (bar, or panel; accent tone for selection mode) |
| `Tool` | Icon-only control with a rich tooltip (name, shortcut, one line of help); `pressed`, `tone`, `badge`, `menu`, `href`, custom `glyph`; `size` md (islands) or sm (window headers) |
| `Panel` | A titled floating card in an island (README note) |
| `Sheet` | A window's chrome (header, move, resize, snap, minimise); `useWindow()` tells content whether it's focused or maximised |
| `Windows`, `wm` | The window manager: renders the windows, the snap preview and the minimised dock |
| `Prompt` | The ⌘K pill that expands in place |
| `Trail`, `Places` | Where you are (folder icons) and where else to go (home, Recent, Shared, Trash) |
| `Graph`, `FolderCanvas`, `FileSheet` | The folder graph with its islands; a file as a sheet |

## The folder graph

- The folder you're in is the **focus** node. Its ancestors run in a line to the left (the breadcrumb, drawn).
  Up to three sibling folders on each side hang off the parent with dashed edges, so you can step sideways.
  Children fan out to the right, edges in the folder's colour.
- **Travel**: click a folder node. Columns are depths from the root, so surviving nodes keep their place and only
  the camera glides. Folder ↔ file morphs the node into the sheet (a view transition).
- **Peek**: a child folder's count bubble expands its children one column further, without travelling.
- **Select**: ⇧ or ⌘ click, space, ⌘A. The dock turns into the selection's tools (count, share, move, pin,
  download, trash, more, clear).
- **Keyboard**: ← parent, → expand or first child, ↑ ↓ along the column, enter open, space select, F2 rename,
  backspace up a level, 0 recentre, = and - zoom, r README.
- **Camera**: the wheel (or a pinch) zooms around the pointer; drag the background to pan, Shift + wheel pans vertically, sideways swipes pan horizontally. The view re-frames on arrival:
  the parent, the focus and everything to its right, plus ancestors while they fit.

## Open questions

- **Large folders.** One column of 36 px nodes reads well up to about 40 children. Beyond that: wrap children into
  a grid cluster under one edge, or group by kind with a count node that expands.
- **Lenses for Recent, Shared and Trash.** They are sheets today. They could also be lenses over the graph: recent
  highlights what changed and dims the rest, shared marks every linked node, trash shows a ghost layer.
- **Drag and drop** onto folder nodes to move (the classic UI has it, `dnd.svelte.ts`), and file drops on the canvas.
- **Touch**: pinch to zoom, long press to select.
- **Public share pages** could use the same canvas, read-only, rooted at the shared folder.
