<!--
  The Markdown editing surface: one CodeMirror 6 document in two modes. `live` draws headings, emphasis, links,
  images, task boxes, Mermaid and math in place and shows the raw syntax only on the lines being edited
  (live-preview.ts); `source` is plain Markdown with line numbers. The text is never reformatted: the document is
  read back byte for byte (markdown-doc.ts) and only the user's own edits change it. Themed with our tokens only.
  Pure: `value` in (two-way), `onchange` after each edit, `onsave` on mod+s; `format(action)` is the formatting
  tray's entry point, `find()` opens find and replace.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Compartment, EditorSelection, EditorState, type ChangeSpec } from '@codemirror/state';
  import {
    EditorView,
    drawSelection,
    highlightActiveLine,
    highlightActiveLineGutter,
    keymap,
    lineNumbers,
  } from '@codemirror/view';
  import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
  import { HighlightStyle, bracketMatching, syntaxHighlighting } from '@codemirror/language';
  import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
  import { languages } from '@codemirror/language-data';
  import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
  import {
    highlightSelectionMatches,
    openSearchPanel,
    search,
    searchKeymap,
  } from '@codemirror/search';
  import { tags as t } from '@lezer/highlight';
  import { cspNonceExtension } from '../csp.ts';
  import { livePreview } from './live-preview.ts';
  import { docState, readDoc } from './markdown-doc.ts';
  import { applyFormat, type FormatAction } from './markdown-format.ts';

  let {
    value = $bindable(''),
    mode = 'live',
    label = 'Markdown',
    onsave,
    onchange,
    resolveAsset,
    autofocus = true,
    readonly = false,
  }: {
    value?: string;
    mode?: 'live' | 'source';
    label?: string;
    onsave?: () => void;
    /** Called with the new text after each edit made in the editor (not for external `value` changes). */
    onchange?: (value: string) => void;
    resolveAsset?: (path: string) => Promise<string | undefined>;
    autofocus?: boolean;
    readonly?: boolean;
  } = $props();

  let host: HTMLDivElement;
  let view: EditorView | undefined;
  const modeSlot = new Compartment();
  const ro = new Compartment();
  let external = false;

  /** Applies a formatting action to every selection range (the tray and the shortcuts). */
  export function format(action: FormatAction) {
    if (!view || readonly) return;
    const v = view;
    const doc = readDoc(v.state);
    v.dispatch(
      v.state.changeByRange((r) => {
        const res = applyFormat(doc, r.from, r.to, action);
        const changes: ChangeSpec[] = res.changes;
        const set = v.state.changes(changes);
        return {
          changes,
          range: res.selection
            ? EditorSelection.range(res.selection.anchor, res.selection.head)
            : r.map(set),
        };
      }),
      { userEvent: 'input.format', scrollIntoView: true },
    );
    v.focus();
  }
  export function find() {
    if (!view) return;
    view.focus();
    openSearchPanel(view);
  }
  export function focus() {
    view?.focus();
  }
  const cmd = (a: FormatAction) => () => (format(a), true);

  const base = EditorView.theme({
    '&': { color: 'var(--color-fg)', backgroundColor: 'var(--color-surface)', height: '100%' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { overflow: 'auto' },
    '.cm-content': { caretColor: 'var(--color-accent)' },
    '.cm-cursor': { borderLeftColor: 'var(--color-accent)', borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
      backgroundColor: 'var(--color-accent-subtle)',
    },
    '.cm-matchingBracket': {
      backgroundColor: 'var(--color-accent-subtle)',
      outline: '1px solid var(--color-accent)',
    },
    // find and replace
    '.cm-panels': {
      backgroundColor: 'var(--color-bg-subtle)',
      color: 'var(--color-fg)',
      font: 'var(--type-ui)',
    },
    '.cm-panels-top': { borderBottom: '1px solid var(--color-border)' },
    '.cm-panel.cm-search': { padding: 'var(--space-2) var(--space-3)' },
    '.cm-panel.cm-search input, .cm-panel.cm-search button, .cm-panel.cm-search label': {
      font: 'var(--type-ui)',
    },
    '.cm-textfield': {
      color: 'var(--color-fg)',
      backgroundColor: 'var(--color-surface)',
      border: '1px solid var(--color-border-strong)',
      borderRadius: 'var(--radius-sm)',
      padding: 'var(--space-1) var(--space-2)',
    },
    '.cm-textfield:focus-visible, .cm-button:focus-visible': {
      outline: '2px solid var(--color-focus)',
    },
    '.cm-button': {
      color: 'var(--color-fg)',
      backgroundColor: 'var(--color-surface)',
      backgroundImage: 'none',
      border: '1px solid var(--color-border-strong)',
      borderRadius: 'var(--radius-sm)',
    },
    '.cm-button:hover': { backgroundColor: 'var(--color-surface-hover)' },
    '.cm-button:active': {
      backgroundImage: 'none',
      backgroundColor: 'var(--color-surface-active)',
    },
    '.cm-panel.cm-search [name=close]': { color: 'var(--color-fg-muted)' },
    '.cm-searchMatch': { backgroundColor: 'var(--color-warning-subtle)' },
    '.cm-searchMatch-selected': {
      backgroundColor: 'var(--color-accent-subtle)',
      outline: '1px solid var(--color-accent)',
    },
    '.cm-selectionMatch': { backgroundColor: 'var(--color-info-subtle)' },
  });

  const sourceTheme = EditorView.theme({
    '.cm-scroller': { font: 'var(--type-code)' },
    '.cm-content': { padding: 'var(--space-3) 0' },
    '.cm-line': { padding: '0 var(--space-4)' },
    '.cm-gutters': {
      backgroundColor: 'var(--color-bg-subtle)',
      color: 'var(--color-fg-subtle)',
      border: 'none',
      borderInlineEnd: '1px solid var(--color-border)',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 var(--space-3) 0 var(--space-2)',
      minWidth: 'var(--space-8)',
    },
    '.cm-activeLine': { backgroundColor: 'var(--color-surface-hover)' },
    '.cm-activeLineGutter': {
      backgroundColor: 'var(--color-surface-active)',
      color: 'var(--color-fg)',
    },
  });

  const liveTheme = EditorView.theme({
    '.cm-scroller': { font: 'var(--type-body)' },
    '.cm-content': {
      padding: 'var(--space-6) 0',
      maxWidth: 'var(--width-reading)',
      marginInline: 'auto',
    },
    '.cm-line': { padding: '0 var(--space-6)' },
    '.lp-h': { fontWeight: 'var(--weight-strong)' },
    '.lp-h1': { font: 'var(--type-title)', letterSpacing: 'var(--tracking-display)' },
    '.lp-h2': { font: 'var(--type-heading)' },
    '.lp-h3, .lp-h4, .lp-h5, .lp-h6': { font: 'var(--type-label)' },
    '.lp-h4, .lp-h5, .lp-h6': { color: 'var(--color-fg-muted)' },
    '.lp-setext-mark': { color: 'var(--color-fg-subtle)' },
    '.lp-strong': { fontWeight: 'var(--weight-strong)' },
    '.lp-em': { fontStyle: 'italic' },
    '.lp-del': { textDecoration: 'line-through', color: 'var(--color-fg-muted)' },
    '.lp-code': {
      font: 'var(--type-code)',
      backgroundColor: 'var(--color-bg-subtle)',
      borderRadius: 'var(--radius-sm)',
      color: 'var(--color-fg)',
    },
    '.lp-link': {
      color: 'var(--color-accent-text)',
      textDecoration: 'underline',
      textUnderlineOffset: '2px',
    },
    '.lp-quote': {
      borderInlineStart: '2px solid var(--color-border-strong)',
      color: 'var(--color-fg-muted)',
    },
    '.lp-fence, .lp-table, .lp-html, .lp-front': { font: 'var(--type-code)' },
    '.lp-fence': { backgroundColor: 'var(--color-bg-subtle)' },
    '.lp-html': { color: 'var(--color-fg-muted)' },
    '.lp-front': { backgroundColor: 'var(--color-bg-subtle)', color: 'var(--color-fg-subtle)' },
    '.lp-fence-mark, .lp-listmark': { color: 'var(--color-fg-subtle)' },
    '.lp-bullet': { color: 'var(--color-fg-subtle)' },
    '.lp-rule': {
      display: 'inline-block',
      width: '100%',
      verticalAlign: 'middle',
      borderTop: '1px solid var(--color-border-strong)',
    },
    '.lp-check': {
      accentColor: 'var(--color-accent)',
      margin: '0 var(--space-1) 0 0',
      verticalAlign: 'middle',
      cursor: 'pointer',
    },
    '.lp-done': { color: 'var(--color-fg-subtle)', textDecoration: 'line-through' },
    '.lp-image': {
      maxWidth: '100%',
      maxHeight: 'calc(var(--space-12) * 6)',
      borderRadius: 'var(--radius)',
      verticalAlign: 'middle',
    },
    '.lp-rendered': { padding: 'var(--space-2) var(--space-6)', cursor: 'text' },
  });

  const highlight = HighlightStyle.define([
    {
      tag: [t.heading1, t.heading2, t.heading3, t.heading4],
      color: 'var(--color-fg)',
      fontWeight: 'var(--weight-strong)',
    },
    { tag: t.strong, fontWeight: 'var(--weight-strong)' },
    { tag: t.emphasis, fontStyle: 'italic' },
    { tag: [t.link, t.url], color: 'var(--color-accent-text)' },
    { tag: [t.monospace, t.string], color: 'var(--color-success)' },
    { tag: [t.quote, t.comment], color: 'var(--color-fg-subtle)' },
    { tag: [t.processingInstruction, t.contentSeparator, t.meta], color: 'var(--color-fg-subtle)' },
    { tag: [t.tagName, t.keyword], color: 'var(--color-accent-text)' },
    { tag: [t.attributeName, t.propertyName], color: 'var(--color-info)' },
    { tag: [t.attributeValue, t.number], color: 'var(--color-warning)' },
  ]);

  const forMode = (m: 'live' | 'source') =>
    m === 'live'
      ? [
          livePreview({ resolveAsset: (p) => resolveAsset?.(p) ?? Promise.resolve(undefined) }),
          liveTheme,
        ]
      : [lineNumbers(), highlightActiveLineGutter(), highlightActiveLine(), sourceTheme];

  /** Fenced-code grammars: `languages` is a table of loaders, so a grammar downloads only when a fence uses it. */
  const grammars = () => markdown({ base: markdownLanguage, codeLanguages: languages });

  function createState(text: string) {
    return docState(text, [
      history(),
      drawSelection(),
      closeBrackets(),
      bracketMatching(),
      search({ top: true }),
      highlightSelectionMatches(),
      EditorView.lineWrapping,
      // CodeMirror injects its own <style>; the strict CSP only lets it through with our nonce
      cspNonceExtension(),
      EditorView.contentAttributes.of({ 'aria-label': label, 'aria-multiline': 'true' }),
      grammars(),
      ro.of(EditorState.readOnly.of(readonly)),
      modeSlot.of(forMode(mode)),
      syntaxHighlighting(highlight),
      base,
      keymap.of([
        { key: 'Mod-s', run: () => (onsave?.(), true), preventDefault: true },
        { key: 'Mod-b', run: cmd('bold'), preventDefault: true },
        { key: 'Mod-i', run: cmd('italic'), preventDefault: true },
        { key: 'Mod-e', run: cmd('code'), preventDefault: true },
        { key: 'Mod-k', run: cmd('link'), preventDefault: true },
        indentWithTab,
        ...closeBracketsKeymap,
        ...searchKeymap,
        ...defaultKeymap,
        ...historyKeymap,
      ]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) {
          value = readDoc(u.state);
          if (!external) onchange?.(value);
        }
      }),
    ]);
  }

  onMount(() => {
    view = new EditorView({ parent: host, state: createState(value) });
    if (autofocus) view.focus();
    return () => view?.destroy();
  });

  $effect(() => {
    const m = mode;
    view?.dispatch({ effects: modeSlot.reconfigure(forMode(m)) });
  });
  $effect(() => {
    const r = readonly;
    view?.dispatch({ effects: ro.reconfigure(EditorState.readOnly.of(r)) });
  });

  // External changes (Reload, Restore) replace the document; our own typing is a no-op here.
  $effect(() => {
    const next = value;
    if (view && next !== readDoc(view.state)) {
      external = true;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } });
      external = false;
    }
  });
</script>

<div class="editor" bind:this={host}></div>

<style>
  .editor {
    height: 100%;
    min-height: 0;
    overflow: hidden;
    background: var(--color-surface);
  }
</style>
