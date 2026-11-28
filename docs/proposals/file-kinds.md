# File kinds

Part of the [Folio proposals](README.md).

The kind comes from the file name (or `--kind`) and is fixed when the file is created. The file name always includes its extension. A rename that changes the extension must keep the kind, or it fails with validation error (CLI exit code 7, see [cli.md](cli.md)).

| Kind          | Extension(s)                   | Stored as                      | Web view            | Web edit                     | Anchored comments            |
|---------------|--------------------------------|--------------------------------|---------------------|------------------------------|------------------------------|
| `markdown`    | `.md`                          | UTF-8 Markdown (GFM)           | Rendered (Mermaid, KaTeX, code highlighting), sanitized | CodeMirror + preview | Line ranges |
| `excalidraw`  | `.excalidraw`                  | Excalidraw scene JSON          | Excalidraw view mode | Excalidraw                  | v2: element IDs              |
| `drawio`      | `.drawio`                      | draw.io XML (`mxfile`)         | draw.io viewer      | Embedded draw.io (self-hosted) | v2: cell IDs                 |
| `sheet`       | `.csv`                         | RFC 4180 CSV, UTF-8            | Read-only grid      | Light grid editor (cells, add/remove rows/cols) | Cells / ranges (A1) |
| `form`        | `.form.yaml`                   | Form definition YAML ([below](#form-formyaml)) | Fill-in form | Form builder + raw YAML | — |
| `html`        | `.html`, or a directory/zip with `index.html` | Entry file + assets in R2 | Sandboxed iframe | Source editor (single-file only) | — |
| `file`        | anything else                  | Raw bytes                      | Inline viewer for images, PDF, text and video; download otherwise | — | — |

Excalidraw is a React component. The web UI mounts it in an isolated island (a small React root, or Excalidraw's own embed) that is lazy-loaded only on excalidraw pages. See [web-ui.md](web-ui.md).

File-kind colors and icons are defined in [design-system.md](design-system.md#file-kinds).

## Sheet (CSV)

- The first row is shown as a header row, but it is stored as ordinary data.
- Cells are addressed with A1 notation (`B3`, `A1:C10`) in comments and in the CLI.
- v2 option: a `.sheet.json` sidecar for column widths and formatting. Not in v1.

## Form (`.form.yaml`)

```yaml
title: Team offsite feedback
description: |            # Markdown
  Takes ~2 minutes.
questions:
  - id: name              # stable, [a-z0-9_]+, unique; used as the response key
    type: short_text      # short_text | long_text | email | number | date
                          # single_choice | multi_choice | dropdown
                          # rating | scale | yes_no
    label: Your name
    help: Optional        # optional, Markdown
    required: false
  - id: venue
    type: single_choice
    label: Preferred venue
    required: true
    options:              # strings, or {id, label} objects (can be mixed)
      - Mountains
      - { id: beach, label: Beach }
      - City
    allow_other: true
  - id: score
    type: scale
    label: How was it?
    min: 1
    max: 10
closes_at: 2026-12-31T00:00:00Z   # optional
confirmation: Thanks!     # optional, Markdown
```

- The server validates the YAML on every write (Zod schema), and the same schema checks each submitted response.
- Option strings are shorthand: `Mountains` means `{id: Mountains, label: Mountains}`. Use `{id, label}` when the label may change but the stored answer must stay stable.
- Responses are stored as JSON `{question_id: value}` together with the form `version` they were submitted against. Changing the questions does not delete old responses.
- **Open/closed state is not in the YAML.** It lives on the `files` row (metadata), so `folio form close` and `folio form open` create no revision and do not touch the content. `closes_at` stays in the YAML because it is part of the definition.
- `folio form schema` prints the schema, and `folio form validate` checks a file before it is pushed.

## HTML

- A **single file** (`report.html`) stores the HTML itself as the content.
- A **bundle** (a directory or `.zip` that contains `index.html`) stores a **manifest** as the content (`path → {sha256, size, content_type}`). Each asset is stored in R2 by content hash under `files/{id}/assets/{sha256}`.
- **Upload flow (CLI):** the CLI hashes every asset, uploads only the ones the server does not have (unchanged assets are skipped), and then commits the manifest. The commit fails with the list of missing hashes if any upload is absent. See [api.md](api.md).
- **Server-side unzip** exists only for small web uploads. The Worker request body limit is 100 MB on the Free and Pro plans and memory is 128 MB, so large bundles must go through the per-asset flow.
- HTML is served from `/raw/...` with `Content-Security-Policy: sandbox allow-scripts allow-forms allow-popups allow-modals` and **without `allow-same-origin`**. Pages run in an opaque origin, so they cannot read cookies or call `/api` as the viewer. The web UI embeds them in an `<iframe sandbox>`.
- **Cookies do not work for `/raw`.** A sandboxed iframe without `allow-same-origin` has an opaque origin. Browsers do not send `SameSite=Lax` session cookies when its subresources (CSS, JS, images) load. So `/raw` is served through **short-lived signed capability paths** (`/raw/t/<signed>/<path>`), not cookies. The signed value covers the file, version and expiry. Relative links inside a bundle keep working because the signature is part of the path prefix.
- **Separate hostname.** User content is served from its own hostname (e.g. `folio-usercontent.<domain>`), as defense in depth. See [security.md](security.md).

## Templates and schemas for agents

`folio kinds` lists the kinds. `folio template <kind>` prints a minimal valid starting file: an empty Excalidraw scene, a blank `mxfile`, a sample form, and so on. This way agents do not have to guess the formats.
