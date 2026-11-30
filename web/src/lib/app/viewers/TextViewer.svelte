<!--
  Text and code files, read-only, in CodeMirror (CodeEditor): line numbers, find (mod+f or the header's Find),
  folding, and a grammar chosen from the file name and loaded on demand. Soft wrap and, for JSON, "Formatted"
  are header tools (HeaderTools). Formatted re-indents the view only; the file keeps its bytes.
  Invalid JSON shows the parser's message and marks the line. `cut` says the text is only the start of the file.
  Pure: text in, nothing out.
-->
<script lang="ts">
  import { Braces, Search, WrapText } from '#lib/icons/index.ts';
  import Tool from '#lib/canvas/Tool.svelte';
  import CodeEditor from './CodeEditor.svelte';
  import HeaderTools from './HeaderTools.svelte';
  import Tray from './Tray.svelte';
  import { formatJson, jsonProblem } from './json.ts';

  let {
    text,
    name,
    cut,
  }: {
    text: string;
    name: string;
    /** Set when the text is only the start of a longer file: the note shown under the editor. */
    cut?: string;
  } = $props();

  const isJson = $derived(/\.(json|geojson|webmanifest)$/i.test(name));
  let wrap = $state(true);
  let formatted = $state(false);
  let editor: CodeEditor | undefined = $state();

  // JSON is parsed once per file; a cut file is not valid by construction, so it gets no verdict.
  const problem = $derived(isJson && !cut ? jsonProblem(text) : null);
  const canFormat = $derived(isJson && !cut && !problem);
  const shown = $derived(canFormat && formatted ? formatJson(text) : text);
  const errorLines = $derived(problem?.line ? [problem.line] : []);
</script>

<HeaderTools tools={headerTools} />

{#snippet headerTools(size: 'sm' | 'md', side: 'right' | 'bottom')}
  <Tray label="Text view">
    <Tool
      icon={Search}
      label="Find"
      shortcut="mod+f"
      onclick={() => editor?.find()}
      {size}
      {side}
    />
    <Tool
      icon={WrapText}
      label="Wrap lines"
      pressed={wrap}
      onclick={() => (wrap = !wrap)}
      {size}
      {side}
    />
    {#if isJson}
      <Tool
        icon={Braces}
        label="Formatted"
        hint={canFormat
          ? 'Re-indent for reading; the file is not changed'
          : 'Only valid JSON can be formatted'}
        pressed={canFormat && formatted}
        disabled={!canFormat}
        onclick={() => (formatted = !formatted)}
        {size}
        {side}
      />
    {/if}
  </Tray>
{/snippet}

<div class="text" data-fill-window>
  {#if problem}
    <p class="problem" role="alert">
      <strong>Not valid JSON.</strong>
      {problem.message}{problem.line && !/line \d/i.test(problem.message)
        ? ` (line ${problem.line})`
        : ''}
    </p>
  {/if}
  <div class="editor">
    <CodeEditor
      bind:this={editor}
      value={shown}
      language="text"
      filename={name}
      label="Contents of {name}"
      readonly
      autofocus={false}
      fold
      {wrap}
      {errorLines}
    />
  </div>
  {#if cut}<p class="cut">{cut}</p>{/if}
</div>

<style>
  .text {
    display: flex;
    flex-direction: column;
    height: 70dvh;
    min-height: 12rem;
    background: var(--color-surface);
  }
  .editor {
    flex: 1;
    min-height: 0;
  }
  .editor :global(.editor) {
    border: 0;
    border-radius: 0;
  }
  .cut {
    margin: 0;
    padding: var(--space-2) var(--space-4);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    background: var(--color-bg-subtle);
    border-top: 1px solid var(--color-border);
  }
  .problem {
    margin: 0;
    padding: var(--space-2) var(--space-4);
    font: var(--type-caption);
    color: var(--color-danger);
    background: var(--color-danger-subtle);
    border-bottom: 1px solid var(--color-border);
  }
</style>
