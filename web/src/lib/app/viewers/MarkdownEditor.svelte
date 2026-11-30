<!--
  Markdown editor: one CodeMirror surface (MarkdownLive) in `live` mode (rendered in place, syntax on the line being
  edited) or `source` mode, with a word count below. Its formatting tray (bold, italic, link, heading, bulleted list,
  code) goes to the window header (HeaderTools). Pure: `value` in (two-way), `onchange` after each edit, `onsave` on
  mod+s; `resolveAsset` maps a relative image path to a loadable URL.
-->
<script lang="ts">
  import { Bold, Code, Heading, Italic, Link, List } from '#lib/icons/index.ts';
  import Tool from '#lib/canvas/Tool.svelte';
  import HeaderTools from './HeaderTools.svelte';
  import MarkdownLive from './MarkdownLive.svelte';
  import { splitFrontMatter } from './markdown-front.ts';
  import { wordCount, type FormatAction } from './markdown-format.ts';
  import Tray from './Tray.svelte';

  let {
    value = $bindable(''),
    layout = $bindable('live'),
    readonly = false,
    ...rest
  }: {
    value?: string;
    layout?: 'live' | 'source';
    readonly?: boolean;
    onchange?: (value: string) => void;
    onsave?: () => void;
    resolveAsset?: (path: string) => Promise<string | undefined>;
  } = $props();

  let editor: MarkdownLive | undefined;

  const actions: {
    action: FormatAction;
    label: string;
    hint?: string;
    shortcut?: string;
    icon: typeof Bold;
  }[] = [
    { action: 'bold', label: 'Bold', shortcut: 'mod+b', icon: Bold },
    { action: 'italic', label: 'Italic', shortcut: 'mod+i', icon: Italic },
    { action: 'link', label: 'Link', shortcut: 'mod+k', icon: Link },
    { action: 'heading', label: 'Heading', hint: 'Cycles #, ##, ### and back', icon: Heading },
    { action: 'bullets', label: 'Bulleted list', icon: List },
    { action: 'code', label: 'Code', shortcut: 'mod+e', icon: Code },
  ];

  const words = $derived(wordCount(splitFrontMatter(value).body));
</script>

{#if !readonly}
  <HeaderTools tools={formatTools} />
{/if}

{#snippet formatTools(size: 'sm' | 'md', side: 'right' | 'bottom')}
  <Tray label="Formatting">
    {#each actions as a (a.action)}
      <Tool
        icon={a.icon}
        label={a.label}
        hint={a.hint}
        shortcut={a.shortcut}
        onclick={() => editor?.format(a.action)}
        {size}
        {side}
      />
    {/each}
  </Tray>
{/snippet}

<div class="md-editor" data-fill-window>
  <div class="surface">
    <MarkdownLive
      bind:this={editor}
      bind:value
      mode={layout}
      label="Markdown"
      {readonly}
      {...rest}
    />
  </div>
  <p class="status" aria-live="off">{words} {words === 1 ? 'word' : 'words'}</p>
</div>

<style>
  .md-editor {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    height: 100%;
  }
  .surface {
    flex: 1;
    min-height: 0;
  }
  .status {
    margin: 0;
    padding: var(--space-1) var(--space-4);
    border-top: 1px solid var(--color-border);
    background: var(--color-bg-subtle);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    font-variant-numeric: tabular-nums;
  }
</style>
