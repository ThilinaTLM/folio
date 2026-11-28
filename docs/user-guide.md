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

## File kinds and editing

| Kind                | Files                | View                                   | Edit (`e`)                           |
| ------------------- | -------------------- | -------------------------------------- | ------------------------------------ |
| Markdown            | `.md`                | rendered (GFM, Mermaid, math, code)    | source editor with live preview      |
| Excalidraw          | `.excalidraw`        | drawing                                | Excalidraw                           |
| draw.io             | `.drawio`            | diagram                                | embedded draw.io                     |
| Sheet               | `.csv`               | grid                                   | cells, add and remove rows/columns   |
| HTML                | `.html`, `.htm`, site | sandboxed page                        | source with live preview (single file only) |
| Other               | anything else        | image, PDF, video, text inline         | not editable; download               |

The kind is fixed by the extension: renaming a file to a different kind is refused. Save with `Ctrl/⌘ S`. If a save
fails, your text stays and you can retry. Saves overwrite: if two people edit the same file, the last save wins, and
there is no version history. Pages run scripts in a sandbox and cannot reach your account.

## Sharing

Choose **Share** on a file or folder. **Create link** makes a view link that expires in 7 days and copies it. You can
instead pick `view` or `edit`, an expiry (never, 1, 7, 30 days or a date) and a label. The full link is shown only
once, when created. Anyone with a link can open it without an account; `edit` links also let them save changes and
add or delete items inside the share. A folder share covers everything inside. Revoke a link from the share dialog or
from **Shared links**.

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
