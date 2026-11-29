# Decisions

Part of the [Folio proposals](README.md). There are no open questions.

- **Brand direction:** **Quiet Paper** ([design-system.md](design-system.md#brand-direction)), replacing Playful: flat and calm.
- **Web UI only.** No CLI, no bundled agent skill and no API tokens. The web UI authenticates with session
  cookies only.
- **Folders** are first-class, with metadata, pins and READMEs ([folders.md](folders.md)).
- **No tags.** Folders, pins and search are enough.
- **No user-to-user ACLs.** Each user owns a tree and shares through links.
- **No comments.** No threads, anchors or `comment` share permission. Shares are `view` or `edit`.
- **No versioning.** No revisions, history, diff or restore, and no `version`/`If-Match`. Writes are last-write-wins ([architecture.md](architecture.md#writes)).
- **Client cache, not local-first.** The SPA loads the whole tree once (`GET /api/tree`, revision `ETag`), resolves
  paths, listings and search on the client, and writes optimistically with rollback. The server holds the only real
  copy: no offline queue, no merge ([architecture.md](architecture.md#client-cache-and-optimistic-writes)). Chosen for
  a fast UI and fewer requests, without the conflict handling that true local-first would need under last-write-wins.
- **Domains:** `folio.tlmtech.dev` for the app, `folio-usercontent.tlmtech.dev` for user content.
- **Cloud resources:** Folio has its own D1 database and R2 bucket, separate from Inkwell.
- **Wrangler, not Terraform.** One `server/wrangler.jsonc` for local dev and deploy; `wrangler deploy` ships the Worker
  and assets, secrets use `wrangler secret put` ([infrastructure.md](infrastructure.md)).
- **D1 migrations** run with `wrangler d1 migrations apply --remote`. No custom runner ([infrastructure.md](infrastructure.md)).
- **Canvas UI** ([canvas.md](canvas.md)): Recent, Shared links and Trash are always sheets; sheets use list or grid
  views, never tables; context menus wherever they mean something; drag and drop to move and upload; touch gestures;
  large folders wrap into a grid cluster; public share pages use a read-only canvas.
