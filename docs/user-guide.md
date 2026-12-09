# User guide

## Signing in

Folio is invite-only. Open the invite link an admin sent you, check the email shown, choose a password (at least 8
characters) and you are signed in. Later, sign in on the login page. Change your password, name and appearance in
**Settings**.

## Finding your way

Your folders appear as a graph filling the window; the root is at the centre. Click a folder to open it, drag to pan,
scroll or pinch to zoom. Files, Recent, Shared links, Trash, Settings and Admin open in windows over the graph. Windows
can be maximised, minimised to a corner tray or snapped to a half.

Press `Ctrl/⌘ K` (or `/`) for the prompt: it searches names and descriptions and runs actions such as New folder and
Upload. Right-click an item (or long-press on touch) for its menu.

## Uploading

- Drag files or folders onto the window, use **Upload** (`u`), or paste files.
- Dropped folders keep their structure.
- A folder or a small `.zip` that contains `index.html` becomes one HTML site. Zips above the server's zip limit
  (20 MiB by default) upload as ordinary files.
- Files over the size limit (25 MiB by default) are refused. A progress tray shows uploads.
- A name must be unique within its folder; uploads that clash get a numbered name.

## Folders

Create with **New folder** (`n`). Rename (`F2`), move (**Move to**), copy (**Copy to**), pin, set a colour, an icon
(emoji) and a one-line description from the menu. A `README.md` in a folder shows as a note you can toggle with `r`.
Download a folder as a zip from its menu.

**Quick Shares** (🔗) is a built-in folder that appears the first time you quick-share from the command line. It holds
files shared that way. You can open, edit, move items in and out of it, and change its colour, icon or pin, but it
cannot be renamed, moved, copied or deleted.

## File kinds and editing

| Kind                | Files                | View                                   | Edit (`e`)                           |
| ------------------- | -------------------- | -------------------------------------- | ------------------------------------ |
| Markdown            | `.md`                | rendered (GFM, Mermaid, math, code, front matter) | Live (formatting drawn in place) or Source |
| Excalidraw          | `.excalidraw`        | drawing                                | Excalidraw                           |
| draw.io             | `.drawio`            | diagram                                | embedded draw.io                     |
| Sheet               | `.csv`, `.tsv`       | grid with frozen header, sort, filter, find | cells, paste, undo, insert and remove rows/columns |
| HTML                | `.html`, `.htm`, site | sandboxed page                        | source with live preview (single file only) |
| Other               | anything else        | image (zoom), PDF, text and code, video, audio | not editable; download   |

- **Markdown:** **Live** shows headings, emphasis, links, task boxes, images, Mermaid and math in place; the syntax
  appears only on the line you are on. **Source** is the plain text. The header has bold, italic, link, heading, list
  and code, and a word count shows while editing. Ticking a task box in Read mode edits the file. YAML front matter
  shows as a small properties block, and relative images such as `![](./chart.png)` load from the document's folder.
- **Sheets:** row 1 stays in view. Sorting and filtering only change the view; **Apply sort** writes the order to the
  file. `Ctrl/⌘ Z` undoes, `Alt Enter` adds a line break in a cell, paste works from any spreadsheet, right-click a
  row or column header for insert and delete, and double-click a column edge to fit it. The separator (`,`, `;` or
  tab), line endings and quoting are kept when you save.
- **Images:** `+`/`-` zoom, `0` fits, `1` shows actual size; scroll or pinch zooms, drag pans, double-click toggles fit
  and actual size. The header switches the background (useful for transparent images).
- **PDF:** page number, zoom, fit width or page, and find in the header. Links open only for web and email addresses.
- **Text and code:** shown with line numbers and highlighting; find with `Ctrl/⌘ F`. JSON has a **Formatted** view
  that changes only the display. Files over 5 MB show their start, with a download for the rest.

Files are saved exactly as written: Folio never reformats them. The kind is fixed by the extension: renaming a file
to a different kind is refused. Save with `Ctrl/⌘ S`. If a save
fails, your text stays and you can retry. Saves overwrite: if two people edit the same file, the last save wins, and
there is no version history. Pages run scripts in a sandbox and cannot reach your account.

## Sharing

Choose **Share** on a file or folder. **Create link** makes a view link that expires in 7 days and copies it. You can
instead pick `view` or `edit`, an expiry (never, 1, 7, 30 days or a date) and a label. Existing links can be copied again from the
Share card (**Copy link**); links made before this was possible show **Replace link** instead. Anyone with a link can open it without an account; `edit` links also let them save changes and
add or delete items inside the share. A folder share covers everything inside. Revoke a link from the Share card or
from **Shared links**.

## Command line (optional)

The `folio` command-line tool lets you, or an AI agent, push, organise and share files from a terminal. Install it
from the project's GitHub releases (see `cli/README.md`). In **Settings → Access tokens**, create a token with a name,
a scope (**Read** to fetch only, **Read and write** to also upload, move and share) and an expiry. Copy it at once,
because it is shown only once. Then run `folio login`. Revoke a token there when you no longer need it. Changing
your password revokes every token.

`folio share ./notes.md` is the quickest way to share: it uploads the file into **Quick Shares** and prints a view
link that expires in 30 days (the file stays). Sharing the same name again updates the file and keeps the link;
`--new` makes a separate copy and link, and `--expires` changes the expiry.

## Trash

Deleting (`Delete`) moves items to the trash, and a folder goes with its contents. `Ctrl/⌘ Z` undoes the last trash.
In **Trash** you can restore an item, delete it forever, or empty the trash. Items are deleted automatically after 30
days. Deleting forever also removes any share links.

## Keyboard shortcuts

Press `?` for the full list in the app. Shortcuts pause while you type in a field.

| Keys                | Action                               |
| ------------------- | ------------------------------------ |
| `Ctrl/⌘ K`, `/`     | open the prompt                      |
| `?`                 | show shortcuts                       |
| `n`                 | new folder                           |
| `u`                 | upload                               |
| `g h` `g r` `g s` `g t` | home, Recent, Shared links, Trash |
| arrows              | travel along the graph               |
| `Enter` / `Space`   | open / select the highlighted node   |
| `F2`                | rename                               |
| `Delete`            | move selection to trash              |
| `Ctrl/⌘ A`          | select everything in the folder      |
| `Backspace`, `Alt ↑` | parent folder                       |
| `= / -`, `0`        | zoom in, out, recentre               |
| `r`                 | show or hide the README              |
| `e`, `Ctrl/⌘ S`     | edit, save (in a file)               |
| `Esc`, `f`, `m`     | close, maximise, minimise a window   |
| `Alt ←` / `Alt →`   | snap a window to a half              |
| `` ` ``             | next window                          |

## Admin

**Admin** (admins only) is reachable from the prompt.

- **Invite someone:** enter their email, an optional note and how long the link lasts (default 7 days). Copy the link
  right away; it is not shown again. Send it to them yourself. Inviting an address again replaces its earlier pending
  invite. Revoke pending invites from the list.
- **Users:** see storage and file counts, change a user's role, or remove a user. The last admin cannot be demoted or
  removed.

The first admin is created at deploy time from the bootstrap secrets; see [deploy](deploy.md).
