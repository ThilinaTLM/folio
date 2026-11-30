# lib/app: shared screen parts (viewers, dialogs, actions)

Talks to the Worker API through the client cache in `lib/store` (the mock store is gone).

## Routes (`src/routes/`)

Signed-in URLs all land on `(app)/[...rest]`. `(app)/+layout.svelte` boots the store (paint from IndexedDB, revalidate; signed-out users go to `/login`) and renders `lib/canvas/Shell.svelte`:
the folder graph (`FolderCanvas`), the always-on islands (places, prompt, account), the windows (`Windows`, `wm.svelte.ts`), the global dialogs, the upload tray, and the drop/paste upload handlers.
`lib/canvas/views.ts` maps each URL to the graph (folders) or a window and its component (`lib/app/pages/*`, `lib/canvas/FileSheet`).

| URL                                                                               | Shows                                                                                                                |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/`                                                                               | redirects to `/files` (`routes/+page.ts`)                                                                            |
| `/files/[...path]`                                                                | folder -> the graph; file -> a `FileSheet` window (viewer by kind, edit mode, previous/next); `?edit` starts editing |
| `/recent`, `/trash`, `/shared`, `/admin`                                          | `pages/Recent`, `Trash`, `Shared` (every share link: status, permission, expiry, revoke), `Admin` (users, invites)   |
| `/settings` (-> profile), `/settings/profile`, `password`, `tokens`, `appearance` | one `pages/Settings` window, sections in `pages/settings/` (`Tokens`: API tokens for the CLI, secret shown once)     |
| anything else                                                                     | `pages/NotFound` window                                                                                              |

Outside the canvas:

| Route                       | Notes                                                                                                                                                                                                                                                                                                    |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/login`, `/invite/[token]` | auth screens (`AuthLayout`); `/login?next=/path` returns there                                                                                                                                                                                                                                           |
| `/s/[token]/[...path]`      | public share view (`lib/app/share`), built from `GET /api/public/:token` by `PublicModel` (memory only): `PublicBar` + `PublicFile` or `PublicFolder`; unknown, expired, revoked, trashed or out-of-subtree paths all show `ShareNotFound`. Edit links save, create and delete; view links are read-only |
| `/design/*`                 | design system gallery                                                                                                                                                                                                                                                                                    |

## Store (`import { store } from '#lib/store/index.ts'`)

Code is in `lib/store`, see `store/README.md` for the architecture (snapshot + pending ops, queue, revisions, IndexedDB, content cache).

Reads (reactive inside `$derived`/templates, no requests): `root`, `resolve(path)`, `pathOf(item)`, `hrefOf(item)`, `ancestors(item)`, `isDescendant(item, ancestorId)`, `folder(id)`, `file(id)`, `item(id)`,
`children(folderId)`, `list(folderId, sort?)` -> `{pinned, folders, files}`, `count(folderId)`, `kindLabel(item)`, `pinned()`, `recent(n)`, `search(q)`, `all()`,
`nameTaken(parentId, name)`, `uniqueName(parentId, name)`, `trashEntries()` (after `loadTrash()`), `sharesOf(targetId?)` (active share markers from the tree), `isShared(item)`,
`actorName(id)`, `usedBytes()`, `me`, `limits`, `status`, `busy`.

Writes (optimistic; the ones that can fail locally return `Result`: `{ok:true,value}` or `{ok:false,error,code}`): `createFolder`, `ensureFolders(path)`, `createFile`, `createFromTemplate`, `rename`, `move`, `copy`,
`setPinned`, `setFolderMeta`, `trash(items)` -> a batch for `restoreTrashed(batch)`, `restore(item)`, `deleteForever(item)`, `emptyTrash()`.
Not optimistic: `saveContent(file, text)` (throws; the editor keeps its text), uploads (`store/upload.svelte.ts`: `uploadEntries`, `pickAndUpload`, `uploadFromTransfer`, `pasteFiles`),
shares (`store.shares.list/create/update/revoke`), auth (`login`, `logout`, `acceptInvite`), admin and profile calls (`store/endpoints.ts`).
Content in components: `useText(() => file)` and `useRawUrl(() => file)` from `store/content.svelte.ts`.

## Parts

- The canvas kit (graph, sheets, islands, tools, prompt) is in `lib/canvas`; this folder holds what screens share.
- `UploadTray` (transfers in flight), `ItemIcon`, `ContextMenu`, `Markdown`.
- Flyouts (anchored cards, no dialogs): `MoveFlyout` (move/copy), `ShareFlyout` (every link has Copy link from `Share.url`; links with `url` absent offer Replace); new folders are named on the graph (`new-folder.ts`), shortcuts are a window (`pages/Shortcuts.svelte`, `/shortcuts`). Open with `ui.*` (`ui.svelte.ts`); the prompt is `ui.palette`.
- `actions.ts`: every item operation with its toast (`trashItems` with undo, `moveInto`, `copyPath`, `itemMenu`/`runItemAction`, `uploadFiles`...). Use these instead of calling the store from UI so feedback stays consistent.
- Selection and drag and drop (drag a node or the selection onto a folder to move it) live in `lib/canvas/Graph.svelte`; the move itself goes through `actions.ts` (`moveInto`).
- `viewers/`: pure components (content in, `onchange` out, no store).
  - Markdown: `MarkdownViewer` (Read: `Markdown.svelte`, `markdown-render.ts`: GFM, highlight.js, lazy Mermaid + KaTeX, DOMPurify; front matter via `markdown-front.ts`, relative images via a `resolveAsset` prop and `markdown-assets.ts`, task boxes via `onedit` and `markdown-tasks.ts`) and `MarkdownEditor` → `MarkdownLive` (one CodeMirror surface, `live` or `source`; `live-preview.ts` decorations; `markdown-format.ts` formatting tray and word count; `markdown-doc.ts` keeps the file's line separator).
  - `SheetViewer`: RevoGrid (lazy, `setNonce`), `csv.ts` (own RFC 4180 parser: detects `,` `;` tab and keeps delimiter, EOL, BOM and quoting), `sheet-model.ts` (pure edits, sort/filter views, find, TSV clipboard), `sheet-editor.ts` (multi-line cells). `delimiter` forces one (`.tsv`).
  - `HtmlViewer` (`src` URL or `source` srcdoc, sandbox without allow-same-origin) / `HtmlEditor` (`SourcePreview`).
  - `ExcalidrawEditor` (lazy React island in `excalidraw/`), `DrawioEditor` (self-hosted iframe, embed protocol).
  - `GenericViewer` (`name,size,contentType,url?,text?,load?`) picks by sub-type: `ImageViewer` (zoom/pan, maths in `zoom.ts`), `PdfViewer` (lazy PDF.js, `pdf.ts`), `TextViewer` (read-only `CodeEditor`, `json.ts`, `textfile.ts`: 5 MB cap and UTF-8 sniffing), video, audio, else a download card. Text and PDF read bytes through `load` (same origin), never the raw URL.
  - `CodeEditor`: CodeMirror 6 with find/replace, closeBrackets, folding, lazy grammars by `filename` (`@codemirror/language-data`).
    Generated static assets: `pnpm --filter web assets` (also `predev`/`prebuild`) fetches draw.io into `static/drawio/` and copies Excalidraw fonts to `static/excalidraw-assets/` (both gitignored).
- `share/`: public link view. Permission is `view` or `edit`. `PublicFile` uses the same viewers as the file window, read-only (edit links add the same mode tabs: Read/Live/Source for markdown, Read/Edit for sheet and html);
  Duplicated from `lib/canvas/FileSheet` on purpose: the draft/save for edit links (saves go through `PublicModel`).

## Shortcuts (`shortcuts.ts`)

`defineShortcut({ keys, description, group, run, when })` inside `onMount`; returns the unregister function. Keys are ui-sdk strings (`mod+k`), several alternatives
(`['j','arrowdown']`), or a two-key chord (`'g t'`). The `?` dialog lists whatever is registered at the time, grouped by `group`.

| Where          | Keys                                                                                                                                                                                                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Everywhere     | `mod+k` / `/` prompt · `?` shortcuts · `n` new folder · `mod+z` undo last move or trash · `g h` My files · `g r` Recent · `g s` Shared · `g t` Trash                                                                                                                                           |
| Folder graph   | arrows travel the edges (← parent, → peek / children) · `enter` open · `space` select · `f2` rename · `delete` trash · `mod+a` select all · `escape` clear · `backspace` up · `u` upload · `0` recentre · `=` `-` zoom · `l` radial / tree · `r` README · drag a node onto a folder to move it |
| Focused window | `escape` close · `f` maximise · `m` minimise · `alt+←` / `alt+→` snap · `j` / `k` next / previous file · `` ` `` next window / graph                                                                                                                                                           |
| File sheet     | `e` edit · `mod+s` save                                                                                                                                                                                                                                                                        |

## Prompt action registry (`palette-actions.svelte.ts`)

The prompt (`lib/canvas/Prompt.svelte`) lists its own global actions (go to Settings / Admin / Shared / Trash, toggle theme, shortcuts, new folder, upload, copy folder path)
and whatever screens contribute while mounted:

```ts
import { registerActions } from '#lib/app/palette-actions.svelte.ts';
onMount(() =>
  registerActions(() => [
    {
      id: 'file:edit',
      label: 'Edit',
      icon: Pencil,
      shortcut: 'e',
      run: toggleEdit,
      when: () => canEdit,
    },
  ]),
);
```

The getter keeps labels and `when` reactive; the returned function unregisters on unmount. Contributed actions show in a "Here" group above the global ones (and in the empty-query
suggestions). An `id` equal to a global one (`act:new-folder`, `act:upload`) replaces it. The palette only shows the shortcut hint; the screen registers the real shortcut itself.

## CSP (strict, nonce-only)

The Worker serves the SPA with `style-src 'self' 'nonce-…'` and no `unsafe-inline` / `unsafe-eval`. What that means here:

- **Inline `style="…"` is blocked** when it comes from markup (`innerHTML`, a sanitizer's parse, `setAttribute`), but CSSOM (`el.style.cssText`, `setProperty`, Svelte's `style:` directive) is allowed. KaTeX and Mermaid emit inline styles, so their output goes through `csp.ts` (`setHtml`, `withInlineStylesAllowed`): styles are set aside before parsing and applied through CSSOM, `<style>` elements are re-created with the nonce from `<meta property="csp-nonce">`.
- `hooks.client.ts` runs first: it turns off Zod's `new Function` probe, sets `EXCALIDRAW_ASSET_PATH`, and points Excalidraw's CDN font source at our copy (`static/excalidraw-assets`).
- `vite.config.ts` has `assetsInlineLimit: 0` (no `data:` fonts) and a tiny plugin that drops SvelteKit's announcer `style` attribute (the same rules are in `base.css`). `scripts/csp-nonce.mjs` puts the nonce placeholder on the built `index.html`'s inline bootstrap script.
- Check after any change to rendering code: `pnpm build`, restart `wrangler dev`, open http://localhost:8787 (not Vite) and listen for `securitypolicyviolation`.

## Dev seed

`pnpm seed` (Worker running) fills the local API with a sample tree: a README, Markdown with Mermaid, KaTeX and code, a sheet, Excalidraw and draw.io files, a single-file HTML page, an HTML bundle, an image, a PDF and a video (`web/scripts/seed/`). It skips what already exists.
