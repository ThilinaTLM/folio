# lib/app: shared screen parts (viewers, forms, dialogs, actions)

Front-end only, on mock data (`#lib/mock/index.ts`). Nothing persists; a reload resets the store.

## Routes (`src/routes/`)

Signed-in URLs all land on `(app)/[...rest]`. `(app)/+layout.svelte` is the canvas (`lib/canvas`, docs/proposals/canvas.md): it draws
the folder graph (`FolderCanvas`), the always-on islands (places, prompt, account), the windows (`Windows`, `wm.svelte.ts`) and the global
dialogs. `lib/canvas/views.ts` maps each URL to the graph (folders) or a window and its component (`lib/app/pages/*`, `lib/canvas/FileSheet`).

| URL | Shows |
|---|---|
| `/` | redirects to `/files` (`routes/+page.ts`) |
| `/files/[...path]` | folder -> the graph; file -> a `FileSheet` window (viewer by kind, comments aside, history drawer, edit mode, previous/next); `?edit` starts editing |
| `/recent`, `/trash`, `/shared`, `/admin` | `pages/Recent`, `Trash`, `Shared` (every share link: status, permission, expiry, revoke), `Admin` |
| `/forms/[id]` (-> responses), `/forms/[id]/edit`, `/forms/[id]/fill`, `/forms/[id]/responses` | `pages/FormEdit`, `FormFillPreview`, `FormResponses` (`lib/app/forms`) |
| `/settings` (-> profile), `/settings/profile`, `password`, `tokens`, `agent`, `appearance` | one `pages/Settings` window, sections in `pages/settings/` |
| anything else | `pages/NotFound` window |

Outside the canvas:

| Route | Notes |
|---|---|
| `/login`, `/invite/[token]` | auth screens (`AuthLayout`) |
| `/s/[token]/[...path]` | public share view (`lib/app/share`): `PublicBar` + `PublicFile` or `PublicFolder`; unknown, expired, revoked, trashed or out-of-subtree paths all show `ShareNotFound` |
| `/design/*` | design system gallery |

Seeded public links (`fols_` tokens; the mock keeps the full token on the share): `/s/fols_8Kd2Lm4Rt9Vx` (acme folder, comment), `/s/fols_Qw71Zc3Hb8Np` (q3-review.md, comment),
`/s/fols_f0ZxJk6Wd2Qa` (offsite form, view), `/s/fols_Rs42Gn7Xf0Cm` (research folder, view), `/s/fols_Ar77Tk2Mw5Dj` (architecture.excalidraw, edit);
revoked/expired for the not-found page: `fols_n3PaYu5Be1Ts`, `fols_Ex09Pv3Lq8Hz`.

## Store (`import { store } from '#lib/mock/index.ts'`)

Reads (reactive inside `$derived`/templates): `root`, `resolve(path)`, `pathOf(item)`, `hrefOf(item)`, `ancestors(item)`, `isDescendant(item, ancestorId)`, `folder(id)`, `file(id)`, `item(id)`,
`children(folderId)`, `list(folderId, sort?)` -> `{pinned, folders, files}`, `count(folderId)`, `kindLabel(item)`, `pinned()`, `recent(n)`, `search(q)`, `all()`,
`nameTaken(parentId, name)`, `uniqueName(parentId, name)`, `trashEntries()`, `content(fileId)`, `revisionsOf(fileId)`, `responsesOf(fileId)`, `threads(fileId)`,
`sharesOf(targetId?)`, `allShares()` (including revoked/expired), `isShared(item)`, `shareByToken(token)` -> `{share, target}` or `null` (unknown, revoked, expired, trashed target),
`user(id)`, `actorName(id)`, `isAgent(id)`, `usedBytes()`; plus raw arrays `users, folders, files, revisions, shares, comments, formResponses, apiTokens, invites`.

Writes: `createFolder`, `createFile`, `rename`, `move`, `copy` (these return `Result`: `{ok:true,value}` or `{ok:false,error}`), `setPinned`, `setFolderMeta`,
`setContent(fileId, text, message?)` (new revision), `externalWrite(fileId, text, authorId, message?)` (demo: another writer saves), `trash(items)` -> batch id, `restore(item)`,
`restoreBatch(id)`, `deleteForever(item)`, `emptyTrash()`, `addComment`, `reply`, `resolveComment`, `createShare` -> `{share, token}`, `updateShare(id, patch)`, `revokeShare`,
`addGuestComment({fileId, body, authorName, shareId, anchor?})`, `setFormState(fileId, 'open'|'closed')`, `submitResponse(fileId, answers, shareId?)`, `deleteResponse(id)`.
Account and admin writes (tokens, invites, roles) live in `account/account.svelte.ts` (`createToken`, `revokeToken`, `createInvite`, `revokeInvite`, `setRole`, `removeUser`).

Token prefixes follow security.md: API tokens `fol_…`, share links `fols_…`. Seed users carry `lastActiveAt`.

## Parts

- The canvas kit (graph, sheets, islands, tools, prompt) is in `lib/canvas`; this folder holds what screens share.
- `ItemList` (flat rows with path, used by Recent), `ItemIcon`, `ContextMenu`, `Markdown`.
- Dialogs: `NewFolderDialog`, `MoveDialog` (move/copy), `ShareDialog`, `ShortcutsDialog`. Open with `ui.*` (`ui.svelte.ts`); the prompt is `ui.palette`.
- `actions.ts`: every item operation with its toast (`trashItems` with undo, `moveInto`, `copyPath`, `itemMenu`/`runItemAction`, `uploadFiles`...). Use these instead of calling the store from UI so feedback stays consistent.
- `selection.svelte.ts`, `list-context.ts` (what rows need from their list), `dnd.svelte.ts` (drag onto a folder to move; Alt copies).
- `viewers/`: `MarkdownViewer`, `SheetViewer`, `HtmlViewer`, `DiagramViewer`, `GenericViewer`, `FormCard`, `CodeEditor`, `CommentsPanel`, `HistoryDrawer`; `anchors.ts` (line/cell selections and re-anchoring), `csv.ts`.
- `forms/`: `FormFill` (props `form`, `state`, `onSubmit`, `preview`), `FormBuilder`, `ResponsesView`; import from `forms/index.ts`.
- `share/`: public link view. `PublicFile` uses the same viewers as the file page, read-only (edit links add a Read/Edit toggle for markdown, sheet and html). Guests comment through `GuestComments`
  (same line/cell anchors, name from `guestName` in `share.ts`); forms use `FormFill` and `store.submitResponse(fileId, answers, share.id)`.
  Duplicated from `lib/canvas/FileSheet` on purpose: the anchor wiring (~30 lines) and the draft/save for edit links (no conflict banner on the public view). `CommentsPanel` is not reused because it posts as the signed-in user.

## Shortcuts (`shortcuts.ts`)

`defineShortcut({ keys, description, group, run, when })` inside `onMount`; returns the unregister function. Keys are ui-sdk strings (`mod+k`), several alternatives
(`['j','arrowdown']`), or a two-key chord (`'g t'`). The `?` dialog lists whatever is registered at the time, grouped by `group`.

| Where | Keys |
|---|---|
| Everywhere | `mod+k` / `/` prompt · `?` shortcuts · `n` new folder · `mod+z` undo last trash · `g h` My files · `g r` Recent · `g s` Shared · `g t` Trash · `g a` Agent setup |
| Folder graph | arrows travel the edges (← parent, → peek / children) · `enter` open · `space` select · `f2` rename · `delete` trash · `mod+a` select all · `escape` clear · `backspace` up · `u` upload · `0` recentre · `=` `-` zoom · `r` README |
| Focused window | `escape` close · `f` maximise · `m` minimise · `alt+←` / `alt+→` snap · `j` / `k` next / previous file · `` ` `` next window / graph |
| File sheet | `c` comment · `]` `[` next/previous thread · `e` edit · `mod+s` save · `h` history · `shift+c` comments |
| Form pages | `e` open the builder · `mod+s` save form · `j`/`k` step through responses (drawer open) |

## Prompt action registry (`palette-actions.svelte.ts`)

The prompt (`lib/canvas/Prompt.svelte`) lists its own global actions (go to Settings / Agent setup / API tokens / Admin / Shared / Trash, toggle theme, shortcuts, new folder, upload, copy folder path)
and whatever screens contribute while mounted:

```ts
import { registerActions } from '#lib/app/palette-actions.svelte.ts';
onMount(() => registerActions(() => [
  { id: 'file:history', label: 'Open history', icon: History, shortcut: 'h', run: () => (historyOpen = true) },
  { id: 'file:edit', label: 'Edit', icon: Pencil, shortcut: 'e', run: toggleEdit, when: () => canEdit },
]));
```

The getter keeps labels and `when` reactive; the returned function unregisters on unmount. Contributed actions show in a "Here" group above the global ones (and in the empty-query
suggestions). An `id` equal to a global one (`act:new-folder`, `act:upload`) replaces it. The palette only shows the shortcut hint; the screen registers the real shortcut itself.
