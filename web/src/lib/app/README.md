# lib/app: the app shell and shared screen parts

Front-end only, on mock data (`#lib/mock/index.ts`). Nothing persists; a reload resets the store.

## Routes (`src/routes/`)

Inside the app shell (`(app)/`, wrapped by `Shell` in `+layout.svelte`):

| Route | Notes |
|---|---|
| `/` | redirects to `/files` (`routes/+page.ts`) |
| `/files/[...path]` | folder -> `FolderView`; file -> `FileView.svelte` (header, viewer by kind, comments panel, history drawer, edit mode) |
| `/recent`, `/trash`, `/search?q=` | listings |
| `/shared` | every share link: status, permission, expiry, revoke |
| `/forms/[id]` , `/forms/[id]/edit`, `/forms/[id]/fill`, `/forms/[id]/responses` | form builder, preview-as-guest, responses table and summary (`lib/app/forms`) |
| `/settings` (-> `/settings/profile`), `/settings/appearance`, `/settings/password`, `/settings/tokens`, `/settings/agent` | account (`lib/app/account`) |
| `/admin` | users, invites, storage (admin only) |

Outside the shell (no sidebar):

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

- `Shell` top bar, sidebar (Drawer under 900px), main, global dialogs. Sets `ui.currentFolderId` consumers.
- `FolderView`, `FileTable` + `ItemRow` (list), `ItemCard` (grid), `ItemList` (flat rows with path), `SelectionBar`, `ContextMenu`, `RenameInput`, `Markdown`.
- Dialogs: `NewFolderDialog`, `MoveDialog` (move/copy), `ShareDialog`, `ShortcutsDialog`, `CommandPalette`. Open with `ui.*` (`ui.svelte.ts`).
- `actions.ts`: every item operation with its toast (`trashItems` with undo, `moveInto`, `copyPath`, `itemMenu`/`runItemAction`, `uploadFiles`...). Use these instead of calling the store from UI so feedback stays consistent.
- `selection.svelte.ts`, `list-context.ts` (what rows need from their list), `dnd.svelte.ts` (drag onto a folder to move; Alt copies).
- `viewers/`: `MarkdownViewer`, `SheetViewer`, `HtmlViewer`, `DiagramViewer`, `GenericViewer`, `FormCard`, `CodeEditor`, `CommentsPanel`, `HistoryDrawer`; `anchors.ts` (line/cell selections and re-anchoring), `csv.ts`.
- `forms/`: `FormFill` (props `form`, `state`, `onSubmit`, `preview`), `FormBuilder`, `ResponsesView`; import from `forms/index.ts`.
- `share/`: public link view. `PublicFile` uses the same viewers as the file page, read-only (edit links add a Read/Edit toggle for markdown, sheet and html). Guests comment through `GuestComments`
  (same line/cell anchors, name from `guestName` in `share.ts`); forms use `FormFill` and `store.submitResponse(fileId, answers, share.id)`.
  Duplicated from `FileView` on purpose: the anchor wiring (~30 lines) and the draft/save for edit links (no conflict banner on the public view). `CommentsPanel` is not reused because it posts as the signed-in user.

## Shortcuts (`shortcuts.ts`)

`defineShortcut({ keys, description, group, run, when })` inside `onMount`; returns the unregister function. Keys are ui-sdk strings (`mod+k`), several alternatives
(`['j','arrowdown']`), or a two-key chord (`'g t'`). The `?` dialog lists whatever is registered at the time, grouped by `group`.

| Where | Keys |
|---|---|
| Everywhere (shell) | `mod+k` palette · `/` search · `?` shortcuts · `n` new folder · `mod+z` undo last trash · `g f` My files · `g r` Recent · `g s` Shared · `g t` Trash · `g a` Agent setup |
| Folder listings | `j`/`k`/arrows move · `enter` open · `f2` rename · `delete` trash · `mod+a` select all · `escape` clear selection |
| File page | `c` comment · `]` `[` next/previous thread · `e` edit · `mod+s` save · `h` history · `shift+c` comments panel · `escape` clear selection |
| Form pages | `e` open the builder · `mod+s` save form · `j`/`k` step through responses (drawer open) |

## Command palette registry (`palette-actions.svelte.ts`)

`CommandPalette` lists its own global actions (go to Settings / Agent setup / API tokens / Admin / Shared / Trash, toggle theme, shortcuts, new folder, upload, copy folder path)
and whatever screens contribute while mounted:

```ts
import { registerActions } from '#lib/app/palette-actions.svelte.ts';
onMount(() => registerActions(() => [
  { id: 'file:history', label: 'Open history', icon: History, shortcut: 'h', run: () => (historyOpen = true) },
  { id: 'file:edit', label: 'Edit', icon: Pencil, shortcut: 'e', run: toggleEdit, when: () => canEdit },
]));
```

The getter keeps labels and `when` reactive; the returned function unregisters on unmount. Contributed actions show in a "This page" group above the global ones (and in the empty-query
suggestions). An `id` equal to a global one (`act:new-folder`, `act:upload`) replaces it. The palette only shows the shortcut hint; the screen registers the real shortcut itself.
