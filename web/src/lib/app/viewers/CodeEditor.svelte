<!--
  CodeMirror 6 source editor themed with our tokens. The EditorView theme only references CSS
  variables (--color-*, --type-code, --space-*), so light/dark follow the app with no JS.
  `value` is two-way; `onsave` fires on mod+s from inside the editor. `errorLines` (1-based) get a danger tint.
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
  import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
  import {
    HighlightStyle,
    bracketMatching,
    indentOnInput,
    syntaxHighlighting,
  } from '@codemirror/language';
  import { markdown } from '@codemirror/lang-markdown';
  import { html } from '@codemirror/lang-html';
  import { yaml } from '@codemirror/lang-yaml';
  import { tags as t } from '@lezer/highlight';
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
  } = $props();

  let host: HTMLDivElement;
  let view: EditorView | undefined;
  const errors = new Compartment();
  const ro = new Compartment();
  let external = false;

  /** Wraps the selection (or inserts the markers); a second press unwraps. */
  function wrap(before: string, after = before) {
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
    { key: 'Mod-b', run: wrap('**'), preventDefault: true },
    { key: 'Mod-i', run: wrap('*'), preventDefault: true },
    { key: 'Mod-e', run: wrap('`'), preventDefault: true },
    { key: 'Mod-k', run: wrap('[', '](url)'), preventDefault: true },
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
          EditorView.lineWrapping,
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
          keymap.of([
            { key: 'Mod-s', run: () => (onsave?.(), true), preventDefault: true },
            ...(language === 'markdown' ? markdownKeys : []),
            indentWithTab,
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
