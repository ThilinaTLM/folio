# Excalidraw files (`.excalidraw`)

Folio uses `@excalidraw/excalidraw` 0.18.1. The file is the JSON scene Excalidraw saves. Start from `folio skills get folio --ref templates/diagram.excalidraw`.

## Minimal scene

```json
{
  "type": "excalidraw",
  "version": 2,
  "source": "https://folio",
  "elements": [],
  "appState": { "viewBackgroundColor": "#ffffff", "gridSize": null },
  "files": {}
}
```

`elements` is an ordered array (later = on top). `files` holds embedded images (leave `{}`).

## Fields every element needs

| Field                             | Notes                                                                                    |
| --------------------------------- | ---------------------------------------------------------------------------------------- |
| `id`                              | unique string, e.g. `"box-a"`                                                            |
| `type`                            | `rectangle`, `ellipse`, `diamond`, `text`, `arrow`, `line`, `freedraw`, `image`, `frame` |
| `x`, `y`, `width`, `height`       | pixels, top-left origin, y grows downward                                                |
| `angle`                           | `0`                                                                                      |
| `strokeColor`, `backgroundColor`  | `"#1e1e1e"`, `"transparent"` or hex such as `"#a5d8ff"`                                  |
| `fillStyle`                       | `"solid"`, `"hachure"`, `"cross-hatch"`, `"zigzag"`                                      |
| `strokeWidth`, `strokeStyle`      | `2`, `"solid"` / `"dashed"` / `"dotted"`                                                 |
| `roughness`, `opacity`            | `1` (sketchy) or `0` (clean), `100`                                                      |
| `roundness`                       | `null` or `{ "type": 3 }` (rounded rectangle). Arrows: `{ "type": 2 }` for curved        |
| `seed`, `version`, `versionNonce` | any integers; use distinct `seed` per element                                            |
| `isDeleted`                       | `false`                                                                                  |
| `groupIds`, `frameId`             | `[]`, `null`                                                                             |
| `boundElements`                   | `null` or `[{ "id": "...", "type": "text" \| "arrow" }]`                                 |
| `updated`, `link`, `locked`       | `1`, `null`, `false`                                                                     |
| `index`                           | optional fractional index string (`"a0"`, `"a1"`, …). Excalidraw fills it if absent      |

## Text

Text element extra fields: `text`, `originalText` (same as `text`), `fontSize` (e.g. `20`), `fontFamily` (`1` Virgil hand-drawn, `2` Helvetica, `3` Cascadia mono, `5` Excalifont), `textAlign` (`left`/`center`/`right`), `verticalAlign` (`top`/`middle`/`bottom`), `containerId` (`null` for free text), `lineHeight` (`1.25`), `autoResize` (`true`).

Rough size: width ≈ `0.6 * fontSize * longest line chars`, height ≈ `fontSize * 1.25 * lines`. Excalidraw recomputes text size on load only for edits, so estimate generously.

## Text inside a shape (binding)

Two linked changes:

1. The shape lists the text: `"boundElements": [{ "id": "box-a-label", "type": "text" }]`.
2. The text has `"containerId": "box-a"`, `"textAlign": "center"`, `"verticalAlign": "middle"`.

Position the text centered inside the shape: `x = shape.x + (shape.width - text.width)/2`, `y = shape.y + (shape.height - text.height)/2`.

## Arrows bound to shapes

Arrow fields: `points` (relative to the arrow's `x`,`y`, first point is `[0,0]`), `startBinding`, `endBinding`, `startArrowhead` (`null`), `endArrowhead` (`"arrow"`), `elbowed` (`false`; `true` for right-angle arrows, then use `"roundness": null`).

```json
{
  "type": "arrow",
  "x": 240,
  "y": 130,
  "width": 120,
  "height": 0,
  "points": [
    [0, 0],
    [120, 0]
  ],
  "startBinding": { "elementId": "box-a", "focus": 0, "gap": 4 },
  "endBinding": { "elementId": "box-b", "focus": 0, "gap": 4 },
  "startArrowhead": null,
  "endArrowhead": "arrow"
}
```

Also add `{ "id": "<arrow id>", "type": "arrow" }` to `boundElements` of both shapes. `focus` is `0` for the middle of the side. `gap` is the pixel distance (about 4–8). Start the arrow at the edge of box A (`x = A.x + A.width + gap`) and end at the edge of B. `width`/`height` equal the bounding box of `points`.

An arrow label is a text with `containerId` set to the arrow id and listed in the arrow's `boundElements`.

## Layout tips

- Use a grid: boxes 160×80, columns 240 apart, rows 140 apart.
- Align centers; keep arrows horizontal or vertical so `points` is simple.
- Colours: `#a5d8ff` blue, `#b2f2bb` green, `#ffec99` yellow, `#ffc9c9` red, `#d0bfff` purple; `strokeColor` `#1e1e1e`.
- `roughness: 0` for formal diagrams, `1` for sketches.
- Keep ids unique, and every `containerId`, `boundElements` id and binding `elementId` must exist. A dangling reference makes Excalidraw drop or mis-draw the element.
- Validate before pushing: `node -e "const s=JSON.parse(require('fs').readFileSync('f.excalidraw','utf8'));if(s.type!=='excalidraw'||!Array.isArray(s.elements))process.exit(1)"`.
