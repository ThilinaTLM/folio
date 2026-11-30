# Markdown, KaTeX and Mermaid in Folio

The viewer renders Markdown with `marked` (GFM) and sanitizes the HTML with DOMPurify. Anything unsafe is removed silently.

## Supported

- GFM: tables, task lists (`- [ ]`, clickable in the viewer), strikethrough, autolinks, footnote-free basic syntax.
- Fenced code with highlighting for: bash/sh/shell/zsh, css, diff/patch, go, javascript/js/jsx/mjs, json/jsonc, markdown/md, python/py, rust/rs, sql, typescript/ts/tsx, xml/html/svg, yaml/yml. Other languages show as plain code.
- Leading YAML front matter (`---` block at the very top) is not rendered as Markdown. It shows as a small properties block. Good for `title`, `status`, `date`.
- Images with a relative path (`![x](./img/a.png)`) load from the same Folio tree. Push the image too. Absolute `https:` images are subject to the site's CSP and may be blocked.
- Links: `http(s)` links open in a new tab.
- Raw HTML is sanitized. No scripts, no event handlers. Don't rely on it.

## KaTeX

- Inline: `$E = mc^2$`. No space just inside the `$`, and `$5 and $6` is not math.
- Block, on its own lines:

```
$$
\int_0^1 x^2\,dx = \tfrac{1}{3}
$$
```

- Rendered with `trust: false` (no `\href`, `\includegraphics`, `\url`). Errors show as red source text rather than failing.

## Mermaid

Use a fenced block with the language `mermaid`:

````
```mermaid
flowchart LR
  A[Client] --> B[API]
  B --> C[(DB)]
```
````

Folio runs Mermaid with `securityLevel: 'strict'`:

- No `click` handlers or links in nodes, no callbacks.
- No HTML in labels (`<br/>` works in most versions, but don't use `<b>`, `<a>`, `<img>`). Use `\n` inside quoted labels, or `<br/>` sparingly.
- Theme follows the viewer (dark or neutral). Don't set `%%{init}%%` themes or colours you need to rely on.
- A syntax error shows "Mermaid error: …" in place of the diagram. After pushing, check by opening the link when it matters.

Good for: `flowchart`, `sequenceDiagram`, `stateDiagram-v2`, `erDiagram`, `classDiagram`, `gantt`, `pie`, `journey`, `mindmap`, `timeline`, `gitGraph`.

### Avoiding syntax errors

- Quote labels with special characters: `A["Save (draft)"]`, `B["a -> b"]`. Parentheses, brackets, braces, `:`, `;`, `#`, `%`, `"` and `/` break unquoted labels.
- Use `#quot;` for a double quote inside a quoted label.
- Node ids: letters, digits, `_`. Don't use reserved words `end`, `graph`, `subgraph` as ids. Write `End` or `done`.
- Start a label with a letter, not `o` or `x` right after `---` (`A---oB` is a circle edge): put a space, `A --- oB`.
- One statement per line. Indent subgraph content. Close every `subgraph` with `end`.
- Sequence diagrams: declare `participant A as "Long name"`. `;` and `#` in messages need entity codes (`#59;`, `#35;`).
- ER diagrams: attribute types are single words, `erDiagram` relationship syntax is `A ||--o{ B : "has"`.
- Gantt: `dateFormat YYYY-MM-DD`, and every task has an id or date.
- Keep diagrams under about 30 nodes; split large ones into several blocks, or use draw.io.
- Don't put a mermaid block inside a list item with inconsistent indentation. Keep it at column 0.
