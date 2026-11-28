<!--
  Markdown editor: CodeMirror source plus a live preview (the same renderer as the viewer).
  Pure: `value` in (two-way), `onchange` after each edit, `onsave` on mod+s. Source / Split toggle.
  Mod+B / I / E / K wrap the selection in bold, italic, code and a link.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { SegmentedControl } from '#lib/components/index.ts';
  import CodeEditor from './CodeEditor.svelte';
  import MarkdownViewer from './MarkdownViewer.svelte';

  let {
    value = $bindable(''),
    onchange,
    onsave,
    readonly = false,
  }: {
    value?: string;
    onchange?: (value: string) => void;
    onsave?: () => void;
    readonly?: boolean;
  } = $props();

  let layout = $state('split');

  // Rendering Mermaid on every keystroke is wasteful: the preview trails typing by a beat.
  let preview = $state(untrack(() => value));
  $effect(() => {
    const v = value;
    const t = setTimeout(() => (preview = v), 150);
    return () => clearTimeout(t);
  });
</script>

<div class="md-editor">
  <div class="bar">
    <SegmentedControl
      size="sm"
      aria-label="Editor layout"
      bind:value={layout}
      options={[
        { value: 'source', label: 'Source' },
        { value: 'split', label: 'Split' },
      ]}
    />
    <span class="hint">Mod+B bold · Mod+I italic · Mod+K link</span>
  </div>
  <div class="edit" data-layout={layout}>
    <CodeEditor
      bind:value
      language="markdown"
      label="Markdown source"
      {onsave}
      {onchange}
      {readonly}
    />
    {#if layout === 'split'}<div class="preview"><MarkdownViewer source={preview} /></div>{/if}
  </div>
</div>

<style>
  .md-editor {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    min-height: 60vh;
  }
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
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
    overflow: auto;
  }
  @media (max-width: 900px) {
    .edit {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
