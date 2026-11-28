<!--
  Single-file HTML editor: CodeMirror (lang-html) beside a sandboxed live preview.
  Pure: `value` in (two-way), `onchange` after each edit, `onsave` on mod+s.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { SegmentedControl } from '#lib/components/index.ts';
  import CodeEditor from './CodeEditor.svelte';
  import HtmlViewer from './HtmlViewer.svelte';

  let {
    value = $bindable(''),
    title = 'Live preview',
    onchange,
    onsave,
    readonly = false,
  }: {
    value?: string;
    title?: string;
    onchange?: (value: string) => void;
    onsave?: () => void;
    readonly?: boolean;
  } = $props();

  let layout = $state('split');
  let preview = $state(untrack(() => value));
  $effect(() => {
    const v = value;
    const t = setTimeout(() => (preview = v), 300); // reloading an iframe per keystroke would flash
    return () => clearTimeout(t);
  });
</script>

<div class="html-editor">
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
    <span class="hint">HTML is saved as-is. Scripts only run inside the sandbox.</span>
  </div>
  <div class="edit" data-layout={layout}>
    <CodeEditor bind:value language="html" label="HTML source" {onsave} {onchange} {readonly} />
    {#if layout === 'split'}<HtmlViewer source={preview} {title} />{/if}
  </div>
</div>

<style>
  .html-editor {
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
  @media (max-width: 900px) {
    .edit {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
