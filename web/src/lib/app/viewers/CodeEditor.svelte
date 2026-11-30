<!--
  CodeMirror 6 source editor themed with our tokens. The EditorView theme only references CSS
  variables (--color-*, --type-code, --space-*), so light/dark follow the app with no JS.
  `value` is two-way; `onsave` fires on mod+s from inside the editor. `errorLines` (1-based) get a danger tint.
  Every language gets find (and replace when editable) on mod+f, only while the editor has focus, and bracket closing.
  `filename` picks a grammar from @codemirror/language-data, loaded on demand; `fold` adds a fold gutter;
  `wrap` toggles soft wrap; `find()` opens the find panel (for a header button).
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Compartment, EditorSelection, EditorState, RangeSetBuilder } from '@codemirror/state';
  import {
    Decoration,
    EditorView,
    drawSelection,
    highlightActiveLine,
    highlightActiveLineGutter,
    keymap,
    lineNumbers,
  } from '@codemirror/view';
  import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
  import { openSearchPanel, search, searchKeymap } from '@codemirror/search';
  import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
  import {
    HighlightStyle,
    LanguageDescription,
    bracketMatching,
    foldGutter,
    foldKeymap,
    indentOnInput,
    syntaxHighlighting,
  } from '@codemirror/language';
  import { markdown } from '@codemirror/lang-markdown';
  import { html } from '@codemirror/lang-html';
  import { yaml } from '@codemirror/lang-yaml';
  import { tags as t } from '@lezer/highlight';
  import { languages } from '@codemirror/language-data';
  import { cspNonceExtension } from '../csp.ts';

  let {
    value = $bindable(''),
    language = 'markdown',
    label = 'Source editor',
    onsave,
    errorLines = [],
    autofocus = true,
    readonly = false,
    onchange,
    filename,
    wrap = true,
    fold = false,
  }: {
    value?: string;
    language?: 'markdown' | 'html' | 'yaml' | 'text';
    label?: string;
    onsave?: () => void;
    /** 1-based line numbers to mark as errors. */
    errorLines?: number[];
    autofocus?: boolean;
    readonly?: boolean;
    /** Called with the new text after each edit made in the editor (not for external `value` changes). */
    onchange?: (value: string) => void;
    /** File name: when `language` is 'text', a grammar is chosen from it and loaded lazily. */
    filename?: string;
    /** Soft wrap long lines. */
    wrap?: boolean;
    /** Show a fold gutter (and fold shortcuts). */
    fold?: boolean;
  } = $props();

  let host: HTMLDivElement;
  let view: EditorView | undefined;
  const errors = new Compartment();
  const ro = new Compartment();
  const wrapping = new Compartment();
  const grammar = new Compartment();

  /** Opens the find panel (focusing the editor), as mod+f does. */
  export function find() {
    if (!view) return;
    view.focus();
    openSearchPanel(view);
  }
  let external = false;

  /** Wraps the selection (or inserts the markers); a second press unwraps. */
  function wrapSelection(before: string, after = before) {
    return (v: EditorView) => {
      v.dispatch(
        v.state.changeByRange((r) => {
          const text = v.state.sliceDoc(r.from, r.to);
          const around = v.state.sliceDoc(Math.max(0, r.from - before.length), r.to + after.length);
          if (r.empty || around !== before + text + after) {
            return {
              changes: [
                { from: r.from, insert: before },
                { from: r.to, insert: after },
              ],
              range: EditorSelection.range(r.from + before.length, r.to + before.length),
            };
          }
          return {
            changes: [
              { from: r.from - before.length, to: r.from },
              { from: r.to, to: r.to + after.length },
            ],
            range: EditorSelection.range(r.from - before.length, r.to - before.length),
          };
        }),
      );
      return true;
    };
  }
  const markdownKeys = [
    { key: 'Mod-b', run: wrapSelection('**'), preventDefault: true },
    { key: 'Mod-i', run: wrapSelection('*'), preventDefault: true },
    { key: 'Mod-e', run: wrapSelection('`'), preventDefault: true },
    { key: 'Mod-k', run: wrapSelection('[', '](url)'), preventDefault: true },
  ];

  function errorExtension(lines: number[]) {
    return EditorView.decorations.compute(['doc'], (state) => {
      const builder = new RangeSetBuilder<Decoration>();
      for (const n of [...new Set(lines)].sort((a, b) => a - b)) {
        if (n >= 1 && n <= state.doc.lines)
          builder.add(
            state.doc.line(n).from,
            state.doc.line(n).from,
            Decoration.line({ class: 'cm-errorLine' }),
          );
      }
      return builder.finish();
    });
  }

  const theme = EditorView.theme({
    '&': { color: 'var(--color-fg)', backgroundColor: 'var(--color-surface)', height: '100%' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { font: 'var(--type-code)', overflow: 'auto' },
    '.cm-content': { padding: 'var(--space-3) 0', caretColor: 'var(--color-accent)' },
    '.cm-line': { padding: '0 var(--space-4)' },
    '.cm-cursor': { borderLeftColor: 'var(--color-accent)', borderLeftWidth: '2px' },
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
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
      backgroundColor: 'var(--color-accent-subtle)',
    },
    '.cm-errorLine': { backgroundColor: 'var(--color-danger-subtle)' },
    '.cm-matchingBracket': {
      backgroundColor: 'var(--color-accent-subtle)',
      outline: '1px solid var(--color-accent)',
    },
  });

  // The find panel (@codemirror/search) and the fold gutter, in our tokens. The theme is injected as a nonce'd <style>.
  const panels = EditorView.theme({
    '.cm-panels': {
      backgroundColor: 'var(--color-bg-subtle)',
      color: 'var(--color-fg)',
      font: 'var(--type-body)',
    },
    '.cm-panels-top': { borderBottom: '1px solid var(--color-border)' },
    '.cm-panels-bottom': { borderTop: '1px solid var(--color-border)' },
    '.cm-panel.cm-search': {
      padding: 'var(--space-2) var(--space-8) var(--space-2) var(--space-3)',
    },
    '.cm-search input, .cm-search button, .cm-search label': { font: 'inherit', fontSize: '0.9em' },
    '.cm-textfield': {
      color: 'var(--color-fg)',
      backgroundColor: 'var(--color-input)',
      border: '1px solid var(--color-border-strong)',
      borderRadius: 'var(--radius-sm)',
      padding: 'var(--space-1) var(--space-2)',
      margin: '0 var(--space-1)',
    },
    '.cm-textfield:focus-visible': {
      outline: '2px solid var(--color-focus)',
      outlineOffset: '-1px',
    },
    '.cm-button': {
      color: 'var(--color-fg)',
      backgroundColor: 'var(--color-surface)',
      backgroundImage: 'none',
      border: '1px solid var(--color-border-strong)',
      borderRadius: 'var(--radius-sm)',
      padding: 'var(--space-1) var(--space-2)',
      margin: '0 var(--space-1)',
      cursor: 'pointer',
    },
    '.cm-button:hover': { backgroundColor: 'var(--color-surface-hover)' },
    '.cm-button:active': {
      backgroundColor: 'var(--color-surface-active)',
      backgroundImage: 'none',
    },
    '.cm-button:focus-visible': { outline: '2px solid var(--color-focus)', outlineOffset: '1px' },
    '.cm-panel.cm-search [name=close]': {
      color: 'var(--color-fg-muted)',
      background: 'none',
      border: 'none',
      cursor: 'pointer',
    },
    '.cm-searchMatch': {
      backgroundColor: 'var(--color-warning-subtle)',
      outline: '1px solid var(--color-warning)',
    },
    '.cm-searchMatch-selected': {
      backgroundColor: 'var(--color-accent-subtle)',
      outline: '1px solid var(--color-accent)',
    },
    '.cm-selectionMatch': { backgroundColor: 'var(--color-accent-subtle)' },
    '.cm-foldGutter .cm-gutterElement': {
      cursor: 'pointer',
      color: 'var(--color-fg-subtle)',
      padding: '0 var(--space-1)',
    },
    '.cm-foldGutter .cm-gutterElement:hover': { color: 'var(--color-fg)' },
    '.cm-foldPlaceholder': {
      backgroundColor: 'var(--color-surface-active)',
      color: 'var(--color-fg-muted)',
      border: 'none',
      borderRadius: 'var(--radius-sm)',
      padding: '0 var(--space-1)',
    },
    '.cm-tooltip': {
      backgroundColor: 'var(--color-surface)',
      color: 'var(--color-fg)',
      border: '1px solid var(--color-border-strong)',
      borderRadius: 'var(--radius-sm)',
    },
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
    { tag: [t.bool, t.null, t.atom], color: 'var(--color-warning)' },
    { tag: [t.typeName, t.className, t.namespace], color: 'var(--color-info)' },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: 'var(--color-info)' },
    { tag: [t.regexp, t.escape, t.special(t.string)], color: 'var(--color-warning)' },
    { tag: [t.operator, t.punctuation], color: 'var(--color-fg-muted)' },
    { tag: t.invalid, color: 'var(--color-danger)' },
  ]);

  /** Grammar for a file name from language-data; the parser's chunk is fetched only when the file is shown. */
  async function grammarFor(name: string | undefined) {
    const d = name ? LanguageDescription.matchFilename(languages, name) : null;
    try {
      return d ? await d.load() : [];
    } catch {
      return [];
    }
  }

  onMount(() => {
    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          drawSelection(),
          history(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          search({ top: true }),
          wrapping.of(wrap ? EditorView.lineWrapping : []),
          grammar.of([]),
          fold ? [foldGutter()] : [],
          // CodeMirror injects its own <style>; the strict CSP only lets it through with our nonce
          cspNonceExtension(),
          EditorView.contentAttributes.of({ 'aria-label': label, 'aria-multiline': 'true' }),
          language === 'html'
            ? html()
            : language === 'markdown'
              ? markdown()
              : language === 'yaml'
                ? yaml()
                : [],
          errors.of(errorExtension(errorLines)),
          ro.of(EditorState.readOnly.of(readonly)),
          syntaxHighlighting(highlight),
          theme,
          panels,
          keymap.of([
            { key: 'Mod-s', run: () => (onsave?.(), true), preventDefault: true },
            ...(language === 'markdown' ? markdownKeys : []),
            indentWithTab,
            ...closeBracketsKeymap,
            ...searchKeymap,
            ...(fold ? foldKeymap : []),
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) {
              value = u.state.doc.toString();
              if (!external) onchange?.(value);
            }
          }),
        ],
      }),
    });
    if (autofocus) view.focus();
    return () => view?.destroy();
  });

  $effect(() => {
    const w = wrap;
    view?.dispatch({ effects: wrapping.reconfigure(w ? EditorView.lineWrapping : []) });
  });
  $effect(() => {
    const name = language === 'text' ? filename : undefined;
    if (!name) return;
    let live = true;
    grammarFor(name).then((g) => live && view?.dispatch({ effects: grammar.reconfigure(g) }));
    return () => {
      live = false;
    };
  });
  $effect(() => {
    const r = readonly;
    view?.dispatch({ effects: ro.reconfigure(EditorState.readOnly.of(r)) });
  });
  $effect(() => {
    const lines = errorLines;
    view?.dispatch({ effects: errors.reconfigure(errorExtension(lines)) });
  });

  // External changes (Reload, Restore) replace the document; our own typing is a no-op here.
  $effect(() => {
    const next = value;
    if (view && next !== view.state.doc.toString()) {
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
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius);
  }
  .editor:focus-within {
    outline: 2px solid var(--color-focus);
    outline-offset: -1px; /* focus ring is 2px; inset so the rounded clip keeps it */
  }
</style>
