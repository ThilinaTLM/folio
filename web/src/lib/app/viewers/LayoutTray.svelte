<!--
  Source / Split switch of a source-and-preview editor, as a Tray of icon Tools.
-->
<script lang="ts">
  import { Code, Columns } from '#lib/icons/index.ts';
  import Tool from '#lib/canvas/Tool.svelte';
  import Tray from './Tray.svelte';
  import type { ToolSide, ToolSize } from './header.svelte.ts';

  let {
    layout = $bindable('split'),
    size = 'sm',
    side = 'bottom',
    hint,
  }: {
    layout?: 'split' | 'source';
    size?: ToolSize;
    side?: ToolSide;
    /** What Source means for this language. */
    hint?: string;
  } = $props();
</script>

<Tray label="Editor layout">
  <Tool
    icon={Columns}
    label="Split"
    hint="Source beside a live preview"
    pressed={layout === 'split'}
    onclick={() => (layout = 'split')}
    {size}
    {side}
  />
  <Tool
    icon={Code}
    label="Source"
    {hint}
    pressed={layout === 'source'}
    onclick={() => (layout = 'source')}
    {size}
    {side}
  />
</Tray>
