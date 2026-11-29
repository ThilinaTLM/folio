# Showcase frames

`/design/screens` (and the live scenes on `/design/canvas`) show the real app in same-origin iframes named
`folio-showcase …`. In such a frame (`lib/showcase.ts`):

- `hooks.client.ts` installs `fixture-server.ts`: every API call is answered from `fixtures.json` (dates moved to
  "now"); writes are refused, so nothing reaches the server.
- Nothing is persisted: no IndexedDB snapshot (`store/idb.ts`), no saved window layout (`canvas/wm.svelte.ts`).
- `scene.ts` replays the scene's steps (click, right-click, keys, typing) to reach its state, and keeps popups open
  when focus moves to another frame.

Add a screen: a scene in `lib/design/screens.ts`. Add data: edit `fixtures.json` (the DTO shapes of `@folio/shared`).
Raw files (images, PDF, video, HTML pages) live in `static/showcase/`.

The production CSP sets `frame-ancestors 'none'`, so the frames only render on the dev server.
