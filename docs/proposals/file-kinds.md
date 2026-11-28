# File kinds

Part of the [Folio proposals](README.md).

The kind comes from the file name (or an explicit `kind` on create) and is fixed when the file is created. The file name always includes its extension. A rename that changes the extension must keep the kind, or it fails with a validation error.

| Kind          | Extension(s)                   | Stored as                      | Web view            | Web edit                     |
|---------------|--------------------------------|--------------------------------|---------------------|------------------------------|
| `markdown`    | `.md`                          | UTF-8 Markdown (GFM)           | Rendered (Mermaid, KaTeX, code highlighting), sanitized | CodeMirror + preview |
| `excalidraw`  | `.excalidraw`                  | Excalidraw scene JSON          | Excalidraw view mode | Excalidraw                  |
| `drawio`      | `.drawio`                      | draw.io XML (`mxfile`)         | draw.io viewer      | Embedded draw.io (self-hosted) |
| `sheet`       | `.csv`                         | RFC 4180 CSV, UTF-8            | Read-only grid      | Light grid editor (cells, add/remove rows/cols) |
| `html`        | `.html`, or a directory/zip with `index.html` | Entry file + assets in R2 | Sandboxed iframe | Source editor (single-file only) |
| `file`        | anything else                  | Raw bytes                      | Inline viewer for images, PDF, text and video; download otherwise | — |

Excalidraw is a React component. The web UI mounts it in an isolated island (a small React root, or Excalidraw's own embed) that is lazy-loaded only on excalidraw pages. See [web-ui.md](web-ui.md).

File-kind colors and icons are defined in [design-system.md](design-system.md#file-kinds).

## Sheet (CSV)

- The first row is shown as a header row, but it is stored as ordinary data.
- Cells are addressed with A1 notation (`B3`, `A1:C10`) in the grid.

## HTML

- A **single file** (`report.html`) stores the HTML itself as the content.
- A **bundle** (a directory or `.zip` that contains `index.html`) stores a **manifest** as the content (`path → {sha256, size, content_type}`). Each asset is stored in R2 by content hash under `files/{id}/assets/{sha256}`.
- **Upload flow (folder upload in the web UI):** the browser hashes every asset, uploads only the ones the server does not have (unchanged assets are skipped), and then commits the manifest. The commit fails with the list of missing hashes if any upload is absent. See [api.md](api.md).
- **Server-side unzip** exists only for small web uploads, up to `MAX_ZIP_UPLOAD_BYTES` (20 MiB by default; see [security.md](security.md#limits)). The Worker request body limit is 100 MB on the Free and Pro plans and memory is 128 MB, so large bundles must go through the per-asset flow.
- HTML is served from `/raw/...` with `Content-Security-Policy: sandbox allow-scripts allow-forms allow-popups allow-modals` and **without `allow-same-origin`**. Pages run in an opaque origin, so they cannot read cookies or call `/api` as the viewer. The web UI embeds them in an `<iframe sandbox>`.
- **Cookies do not work for `/raw`.** A sandboxed iframe without `allow-same-origin` has an opaque origin. Browsers do not send `SameSite=Lax` session cookies when its subresources (CSS, JS, images) load. So `/raw` is served through **short-lived signed capability paths** (`/raw/t/<signed>/<path>`), not cookies. The signed value covers the file, content hash and expiry. Relative links inside a bundle keep working because the signature is part of the path prefix.
- **Separate hostname.** User content is served from its own hostname (`folio-usercontent.tlmtech.dev`), as defense in depth. See [security.md](security.md).

## Templates

*New file* in the web UI asks for a kind and starts from a minimal valid file: an empty Excalidraw scene, a blank `mxfile`, an empty CSV, and so on.
