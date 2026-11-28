<!--
  Source beside a live preview: CodeMirror on one side, `preview(source)` on the other. MarkdownEditor and
  HtmlEditor are thin wrappers. Pure: `value` in (two-way), `onchange` after each edit, `onsave` on mod+s.
  `layout` is 'split' or 'source' and bindable, so a host drives it from its own header; `flush` fills the host
  edge to edge (the window is the frame, a hairline separates the halves). Without `flush` a small tray
  bar carries the layout switch (`bar={false}` when the host already has one).
  The preview trails typing by `debounce` ms (rendering Mermaid or reloading an iframe per keystroke is wasteful).
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import CodeEditor from './CodeEditor.svelte';
  import LayoutTray from './LayoutTray.svelte';

  let {
    value = $bindable(''),
    layout = $bindable('split'),
    language,
    label,
    hint,
    preview,
    padded = false,
    flush = false,
    bar = !flush,
    debounce = 150,
    readonly = false,
    onchange,
    onsave,
  }: {
    value?: string;
    layout?: 'split' | 'source';
    language: 'markdown' | 'html';
    label: string;
    /** A line of help beside the layout switch. */
    hint?: string;
    preview: Snippet<[string]>;
    /** Give the preview comfortable padding (a document), instead of running it to the edges (a page). */
    padded?: boolean;
    flush?: boolean;
    bar?: boolean;
    debounce?: number;
    readonly?: boolean;
    onchange?: (value: string) => void;
    onsave?: () => void;
  } = $props();

  let shown = $state(untrack(() => value));
  $effect(() => {
    const v = value;
    const t = setTimeout(() => (shown = v), debounce);
    return () => clearTimeout(t);
  });
</script>

<div class="source-preview" data-flush={flush || undefined} data-fill-window={flush || undefined}>
  {#if bar}
    <div class="bar">
      <LayoutTray bind:layout {hint} />
      {#if hint}<span class="hint">{hint}</span>{/if}
    </div>
  {/if}
  <div class="edit" data-layout={layout}>
    <CodeEditor bind:value {language} {label} {onsave} {onchange} {readonly} />
    {#if layout === 'split'}
      <div class="preview" data-padded={padded || undefined}>{@render preview(shown)}</div>
    {/if}
  </div>
</div>

<style>
  .source-preview {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    min-height: 60vh;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    flex-wrap: wrap;
  }
  .hint {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .edit {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-6);
    min-height: 0;
  }
  .edit[data-layout='source'] {
    grid-template-columns: minmax(0, 1fr);
  }
  .preview {
    min-width: 0;
    min-height: 0;
    overflow: auto;
  }
  /* flush: the window is the frame; the source runs to its edges and the preview sits behind a hairline */
  .source-preview[data-flush] {
    gap: 0;
    min-height: 0;
  }
  .source-preview[data-flush] .edit {
    gap: 0;
    grid-template-rows: minmax(0, 1fr);
  }
  .source-preview[data-flush] .preview {
    border-inline-start: 1px solid var(--color-border);
  }
  .source-preview[data-flush] .preview[data-padded] {
    padding: var(--space-4) var(--space-6);
  }
  .source-preview[data-flush] :global(.editor) {
    border: 0;
    border-radius: 0;
  }
  .source-preview[data-flush] :global(.editor:focus-within) {
    outline: none;
  }
  @media (max-width: 900px) {
    .edit {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
