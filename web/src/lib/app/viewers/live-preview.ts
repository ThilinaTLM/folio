/**
 * Live preview for Markdown in CodeMirror 6: the document stays plain text, and decorations draw it the way it
 * will read. Syntax marks (`#`, `**`, `[](…)`, `>`, list bullets) are hidden on every line the selection is not on;
 * headings, emphasis, inline code, links, quotes and code fences are styled in place; images, task checkboxes and
 * horizontal rules are widgets; Mermaid and KaTeX blocks render through the same sanitised path as the Read view
 * (`renderMarkdown` + `enhance`) until the caret enters them. Tables, HTML blocks and front matter stay source with
 * styling. Nothing here writes to the document, except the task checkbox, which flips one character.
 * Line heights do not depend on the caret: a line's font comes from its block class, never from whether it is active.
 */
import { syntaxTree } from '@codemirror/language';
import { EditorState, StateField, type Range } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { enhance, renderMarkdown } from './markdown-render.ts';
import { frontMatter } from './markdown-front.ts';
import { isRelativeAsset } from './markdown-assets.ts';

export interface LiveOptions {
  /** Where a relative image path lives (a signed URL), or undefined when it is not in the tree. */
  resolveAsset?: (path: string) => Promise<string | undefined>;
}

type SyntaxNode = ReturnType<typeof syntaxTree>['topNode'];

// ---- widgets -------------------------------------------------------------------------------------

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const s = document.createElement('span');
    s.className = 'lp-bullet';
    s.textContent = '•';
    s.setAttribute('aria-hidden', 'true');
    return s;
  }
}

class RuleWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const s = document.createElement('span');
    s.className = 'lp-rule';
    s.setAttribute('aria-hidden', 'true');
    return s;
  }
}

class CheckWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }
  eq(o: CheckWidget) {
    return o.checked === this.checked;
  }
  toDOM(view: EditorView) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'lp-check';
    box.checked = this.checked;
    box.tabIndex = -1;
    box.setAttribute('aria-label', 'Task');
    const flip = (e: Event) => {
      e.preventDefault();
      toggleTaskAt(view, view.posAtDOM(box));
    };
    box.addEventListener('mousedown', (e) => e.preventDefault());
    box.addEventListener('click', flip);
    return box;
  }
  ignoreEvent() {
    return true;
  }
}

/** Flips the `[ ]` / `[x]` that starts at `pos`, if there is one. */
export function toggleTaskAt(view: EditorView, pos: number): boolean {
  const mark = view.state.sliceDoc(pos, pos + 3);
  if (!/^\[[ xX]\]$/.test(mark)) return false;
  view.dispatch({
    changes: { from: pos + 1, to: pos + 2, insert: mark[1] === ' ' ? 'x' : ' ' },
    userEvent: 'input.toggle',
  });
  return true;
}

class ImageWidget extends WidgetType {
  constructor(
    readonly alt: string,
    readonly src: string,
    readonly resolve?: LiveOptions['resolveAsset'],
  ) {
    super();
  }
  eq(o: ImageWidget) {
    return o.alt === this.alt && o.src === this.src;
  }
  toDOM(view: EditorView) {
    const img = document.createElement('img');
    img.className = 'lp-image';
    img.alt = this.alt;
    const settle = () => view.requestMeasure();
    img.addEventListener('load', settle);
    img.addEventListener('error', () => {
      img.classList.add('lp-image-broken');
      settle();
    });
    if (isRelativeAsset(this.src)) {
      void this.resolve?.(this.src).then((url) => {
        if (url) img.src = url;
        else img.classList.add('lp-image-broken');
      });
    } else if (/^(https?:|data:image\/|blob:)/i.test(this.src)) {
      img.src = this.src;
    } else {
      img.classList.add('lp-image-broken');
    }
    return img;
  }
}

/** A Mermaid diagram or a `$$` math block, drawn by the Read view's renderer. */
class RenderedWidget extends WidgetType {
  constructor(readonly source: string) {
    super();
  }
  eq(o: RenderedWidget) {
    return o.source === this.source;
  }
  toDOM(view: EditorView) {
    const box = document.createElement('div');
    box.className = 'lp-rendered prose md';
    box.innerHTML = renderMarkdown(this.source); // sanitised by DOMPurify, as in the Read view
    void enhance(box).then(() => view.requestMeasure());
    // A click opens the block for editing: the caret goes in, which removes the widget.
    box.addEventListener('mousedown', (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: view.posAtDOM(box) } });
      view.focus();
    });
    return box;
  }
  get estimatedHeight() {
    return 120;
  }
  ignoreEvent() {
    return true;
  }
}

// ---- decorations ---------------------------------------------------------------------------------

const line = (cls: string) => Decoration.line({ class: cls });
const hide = Decoration.replace({});
const lines = {
  h: [1, 2, 3, 4, 5, 6].map((n) => line(`lp-h lp-h${n}`)),
  quote: line('lp-quote'),
  fence: line('lp-fence'),
  table: line('lp-table'),
  html: line('lp-html'),
  front: line('lp-front'),
  setext: line('lp-setext-mark'),
};

/** The text of a block's marker plus the space that follows it. */
function withSpace(state: EditorState, from: number, to: number): number {
  return state.sliceDoc(to, to + 1) === ' ' ? to + 1 : to;
}

function urlOf(state: EditorState, node: SyntaxNode): string | undefined {
  const url = node.getChild('URL');
  if (!url) return undefined;
  return state.sliceDoc(url.from, url.to).replace(/^<|>$/g, '');
}

export function buildLive(
  state: EditorState,
  ranges: readonly { from: number; to: number }[],
  options: LiveOptions = {},
): DecorationSet {
  const doc = state.doc;
  const out: Range<Decoration>[] = [];
  const active = new Set<number>();
  for (const r of state.selection.ranges) {
    const a = doc.lineAt(r.from).number;
    const b = doc.lineAt(r.to).number;
    for (let n = a; n <= b; n++) active.add(n);
  }
  const isActive = (pos: number) => active.has(doc.lineAt(pos).number);
  const front = doc.sliceString(0, 3) === '---' ? frontMatter(doc.sliceString(0, 20_000)) : null;
  const fmEnd = front ? front.length : 0;
  if (front) {
    const last = doc.lineAt(Math.max(0, fmEnd - 1)).number;
    for (let n = 1; n <= last; n++) out.push(lines.front.range(doc.line(n).from));
  }
  const lineRange = (cls: Decoration, from: number, to: number) => {
    for (let n = doc.lineAt(from).number, end = doc.lineAt(to).number; n <= end; n++) {
      out.push(cls.range(doc.line(n).from));
    }
  };

  for (const { from, to } of ranges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter(ref) {
        if (ref.to <= fmEnd) return false;
        const name = ref.name;
        const parent = ref.node.parent?.name ?? '';
        if (/^ATXHeading[1-6]$/.test(name)) {
          out.push(lines.h[Number(name.slice(10)) - 1]!.range(doc.lineAt(ref.from).from));
        } else if (name === 'SetextHeading1' || name === 'SetextHeading2') {
          const level = name === 'SetextHeading1' ? 1 : 2;
          const first = doc.lineAt(ref.from);
          const last = doc.lineAt(ref.to);
          for (let n = first.number; n < last.number; n++)
            out.push(lines.h[level - 1]!.range(doc.line(n).from));
          out.push(lines.setext.range(last.from));
        } else if (name === 'HeaderMark' && parent.startsWith('ATXHeading')) {
          if (!isActive(ref.from))
            out.push(hide.range(ref.from, withSpace(state, ref.from, ref.to)));
        } else if (name === 'StrongEmphasis') {
          out.push(Decoration.mark({ class: 'lp-strong' }).range(ref.from, ref.to));
        } else if (name === 'Emphasis') {
          out.push(Decoration.mark({ class: 'lp-em' }).range(ref.from, ref.to));
        } else if (name === 'Strikethrough') {
          out.push(Decoration.mark({ class: 'lp-del' }).range(ref.from, ref.to));
        } else if (name === 'InlineCode') {
          const marks = ref.node.getChildren('CodeMark');
          if (marks.length >= 2) {
            out.push(
              Decoration.mark({ class: 'lp-code' }).range(
                marks[0]!.to,
                marks[marks.length - 1]!.from,
              ),
            );
          }
        } else if (
          (name === 'EmphasisMark' || name === 'StrikethroughMark' || name === 'CodeMark') &&
          parent !== 'FencedCode'
        ) {
          if (!isActive(ref.from)) out.push(hide.range(ref.from, ref.to));
        } else if (name === 'Link') {
          const marks = ref.node.getChildren('LinkMark');
          const url = urlOf(state, ref.node);
          if (url !== undefined && marks.length >= 3 && marks[0]!.to < marks[1]!.from) {
            out.push(
              Decoration.mark({ class: 'lp-link', attributes: { 'data-href': url } }).range(
                marks[0]!.to,
                marks[1]!.from,
              ),
            );
            if (!isActive(ref.from)) {
              out.push(hide.range(marks[0]!.from, marks[0]!.to));
              // a replaced range cannot cross a line break
              if (doc.lineAt(marks[1]!.from).number === doc.lineAt(ref.to).number)
                out.push(hide.range(marks[1]!.from, ref.to));
            }
          }
        } else if (name === 'Image') {
          const url = urlOf(state, ref.node);
          const text = state.sliceDoc(ref.from, ref.to);
          if (url && !text.includes('\n') && !isActive(ref.from)) {
            const alt = /^!\[([^\]]*)\]/.exec(text)?.[1] ?? '';
            out.push(
              Decoration.replace({ widget: new ImageWidget(alt, url, options.resolveAsset) }).range(
                ref.from,
                ref.to,
              ),
            );
          } else if (url) {
            out.push(Decoration.mark({ class: 'lp-link' }).range(ref.from, ref.to));
          }
          return false;
        } else if (name === 'Blockquote') {
          lineRange(lines.quote, ref.from, ref.to);
        } else if (name === 'QuoteMark') {
          if (!isActive(ref.from))
            out.push(hide.range(ref.from, withSpace(state, ref.from, ref.to)));
        } else if (name === 'ListMark' && parent === 'ListItem') {
          const bullet = ref.node.parent?.parent?.name === 'BulletList';
          if (bullet && !isActive(ref.from)) {
            const task = ref.node.parent!.getChild('Task');
            out.push(
              task
                ? hide.range(ref.from, ref.to)
                : Decoration.replace({ widget: new BulletWidget() }).range(ref.from, ref.to),
            );
          } else if (!bullet) {
            out.push(Decoration.mark({ class: 'lp-listmark' }).range(ref.from, ref.to));
          }
        } else if (name === 'TaskMarker') {
          const checked = /x/i.test(state.sliceDoc(ref.from + 1, ref.from + 2));
          out.push(
            Decoration.replace({ widget: new CheckWidget(checked) }).range(ref.from, ref.to),
          );
          if (checked) {
            const task = ref.node.parent!;
            if (task.to > ref.to) {
              out.push(Decoration.mark({ class: 'lp-done' }).range(ref.to, task.to));
            }
          }
        } else if (name === 'HorizontalRule') {
          if (!isActive(ref.from))
            out.push(Decoration.replace({ widget: new RuleWidget() }).range(ref.from, ref.to));
          else out.push(Decoration.mark({ class: 'lp-listmark' }).range(ref.from, ref.to));
        } else if (name === 'FencedCode') {
          lineRange(lines.fence, ref.from, ref.to);
        } else if ((name === 'CodeMark' || name === 'CodeInfo') && parent === 'FencedCode') {
          out.push(Decoration.mark({ class: 'lp-fence-mark' }).range(ref.from, ref.to));
        } else if (name === 'Table') {
          lineRange(lines.table, ref.from, ref.to);
          return false;
        } else if (name === 'HTMLBlock' || name === 'CommentBlock') {
          lineRange(lines.html, ref.from, ref.to);
          return false;
        }
        return undefined;
      },
    });
  }
  return Decoration.set(out, true);
}

// ---- block widgets (a state field: a plugin cannot provide block decorations) -----------------------

const MATH = /^\$\$[ \t]*\n?[\s\S]+?\n?[ \t]*\$\$[ \t]*$/;

function blockWidgets(state: EditorState): DecorationSet {
  const out: Range<Decoration>[] = [];
  const top = syntaxTree(state).topNode;
  for (let n: SyntaxNode | null = top.firstChild; n; n = n.nextSibling) {
    let source: string | undefined;
    if (n.name === 'FencedCode') {
      const info = n.getChild('CodeInfo');
      const lang = info
        ? state.sliceDoc(info.from, info.to).trim().split(/\s+/)[0]!.toLowerCase()
        : '';
      if (lang === 'mermaid' && n.getChild('CodeText')) source = state.sliceDoc(n.from, n.to);
    } else if (n.name === 'Paragraph' && state.sliceDoc(n.from, n.from + 2) === '$$') {
      const text = state.sliceDoc(n.from, n.to);
      if (MATH.test(text)) source = text;
    }
    if (source === undefined) continue;
    const touched = state.selection.ranges.some((r) => r.from <= n.to && r.to >= n.from);
    if (touched) continue;
    out.push(
      Decoration.replace({ widget: new RenderedWidget(source), block: true }).range(n.from, n.to),
    );
  }
  return Decoration.set(out, true);
}

const blocks = StateField.define<DecorationSet>({
  create: blockWidgets,
  update(value, tr) {
    return tr.docChanged || tr.selection || syntaxTree(tr.state) !== syntaxTree(tr.startState)
      ? blockWidgets(tr.state)
      : value;
  },
  provide: (f) => EditorView.decorations.from(f),
});

// ---- the extension -------------------------------------------------------------------------------

/** Opens an http(s) link under a ctrl/cmd-click. */
const openLinks = EditorView.domEventHandlers({
  click(e) {
    if (!(e.metaKey || e.ctrlKey) || !(e.target instanceof HTMLElement)) return false;
    const href = e.target.closest<HTMLElement>('.lp-link')?.dataset.href;
    if (!href || !/^https?:/i.test(href)) return false;
    window.open(href, '_blank', 'noopener,noreferrer');
    return true;
  },
});

export function livePreview(options: LiveOptions = {}) {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildLive(view.state, view.visibleRanges, options);
      }
      update(u: ViewUpdate) {
        if (
          u.docChanged ||
          u.selectionSet ||
          u.viewportChanged ||
          syntaxTree(u.state) !== syntaxTree(u.startState)
        ) {
          this.decorations = buildLive(u.state, u.view.visibleRanges, options);
        }
      }
    },
    { decorations: (v) => v.decorations },
  );
  return [plugin, blocks, openLinks];
}
