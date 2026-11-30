# draw.io files (`.drawio`)

Folio stores the XML as is and opens it in an embedded draw.io editor. Write **uncompressed** XML (not the base64 deflate form). Start from `folio skills get folio --ref templates/diagram.drawio`.

## Skeleton

```xml
<mxfile host="folio">
  <diagram id="page-1" name="Page-1">
    <mxGraphModel dx="800" dy="600" grid="1" gridSize="10" page="1" pageWidth="827" pageHeight="1169">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
        <!-- your cells: parent="1" -->
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

Cells `0` (root) and `1` (default layer) are required. Every other cell has a unique `id` and `parent="1"` (or a container's id).

## Vertex and edge

```xml
<mxCell id="a" value="Client" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
  <mxGeometry x="40" y="40" width="120" height="60" as="geometry" />
</mxCell>
<mxCell id="e1" value="HTTPS" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;" edge="1" parent="1" source="a" target="b">
  <mxGeometry relative="1" as="geometry" />
</mxCell>
```

- Vertices: `vertex="1"` plus `<mxGeometry x y width height as="geometry"/>`.
- Edges: `edge="1"`, `source` and `target` ids, `<mxGeometry relative="1" as="geometry"/>`. Optional waypoints: `<Array as="points"><mxPoint x="200" y="80"/></Array>` inside the geometry.
- Escape XML in `value`: `&amp;`, `&lt;`, `&gt;`, `&quot;`. With `html=1` a line break is `&lt;br&gt;`.

## Common styles (semicolon separated)

| Want                | Style                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Rounded box         | `rounded=1;whiteSpace=wrap;html=1;`                                                                                    |
| Ellipse / diamond   | `ellipse;whiteSpace=wrap;html=1;` / `rhombus;whiteSpace=wrap;html=1;`                                                  |
| Database            | `shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;size=15;`                                                         |
| Actor               | `shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;`                                                |
| Cloud               | `ellipse;shape=cloud;whiteSpace=wrap;html=1;`                                                                          |
| Text only           | `text;html=1;align=center;verticalAlign=middle;`                                                                       |
| Container / group   | `swimlane;whiteSpace=wrap;html=1;startSize=30;` (children use `parent="<swimlane id>"` and coordinates relative to it) |
| Colours             | `fillColor=#d5e8d4;strokeColor=#82b366;fontColor=#333333;`                                                             |
| Dashed              | `dashed=1;`                                                                                                            |
| Orthogonal edge     | `edgeStyle=orthogonalEdgeStyle;rounded=0;`                                                                             |
| Straight / curved   | no `edgeStyle` / `curved=1;`                                                                                           |
| Arrowheads          | `endArrow=block;startArrow=none;endFill=1;` (also `classic`, `open`, `oval`, `diamondThin`)                            |
| Edge label position | label is `value` on the edge cell                                                                                      |

Colour pairs: blue `#dae8fc`/`#6c8ebf`, green `#d5e8d4`/`#82b366`, yellow `#fff2cc`/`#d6b656`, red `#f8cecc`/`#b85450`, purple `#e1d5e7`/`#9673a6`.

## Multiple pages

Add more `<diagram id="page-2" name="Deployment">` elements inside `<mxfile>`, each with its own `mxGraphModel` and cells 0 and 1. Ids must be unique within a page; `diagram id` unique per file.

## Layout tips

- Grid of 10. Boxes 120×60, 80 px gaps. Flow left to right, or top to bottom.
- Give edges `source` and `target` so they follow the boxes when moved; keep `edgeStyle=orthogonalEdgeStyle` for clean routing.
- Make containers large enough for their children, and put them first in the file so they sit behind.
- Check the XML is well formed before pushing: `xmllint --noout f.drawio` (if installed). `folio push` also validates.
