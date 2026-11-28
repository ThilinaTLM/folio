# Overview

Part of the [Folio proposals](README.md).

## Summary

Folio is a self-hosted, Cloudflare-native place to **store, share, view and lightly edit** files, with a focus on artifacts that AI agents produce. The interface is the **web UI**: people upload, organise, view and share files and make small edits by hand.

Inkwell was a diagram dashboard with a heavy editor UI. Folio flips that priority: the content is made elsewhere, and the web app stores and presents it, with light editing only.

## Goals

1. **Native source formats.** Each file is stored in a plain text format that agents already know (Markdown, Excalidraw JSON, draw.io XML, CSV, HTML), so it can be uploaded as is and downloaded unchanged. See [file-kinds.md](file-kinds.md).
2. **Sharing** of single files or folders by link, with view or edit permission and an optional expiry.
3. A **graph-first canvas UI** with no fixed chrome ([canvas.md](canvas.md)).
4. Keep the cheap, low-maintenance Cloudflare model: Worker + D1 + R2, one deploy. See [architecture.md](architecture.md).
5. A **small, consistent design system** (tokens first, then components) so the UI can be re-branded by swapping one file. See [design-system.md](design-system.md).

## Non-goals

- Real-time collaborative editing (CRDT/OT). Writes are last-write-wins ([architecture.md](architecture.md#writes)).
- Comments and review threads.
- Version history (revisions, diff, restore). A file has one current content. The trash is the only undo for deletes.
- A CLI, an agent skill and API tokens. Folio is web-only.
- Server-side rendering, thumbnails or format conversion.
- Formulas in sheets, XLSX import or export.
- Public sign-up. The instance is invite-only, as in Inkwell.
- Mobile-first UI. The UI should work on small screens but is designed for desktop.
- Offline sync, local-first storage or a `git`-like working copy. The SPA caches the tree and writes optimistically, but the server holds the only real copy ([architecture.md](architecture.md#client-cache-and-optimistic-writes)).
- Tags across folders.
- User-to-user ACLs. Each user owns a tree and shares through links.
- Full-text search of file contents. Search covers names and descriptions only.
