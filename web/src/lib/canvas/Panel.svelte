<!--
  A floating card inside an island: a titled note, a peek, a small form. Taller content scrolls inside.
    <Island at="bl" id="readme"><Panel title="README" onclose={…}><Markdown … /></Panel></Island>
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Close } from '#lib/icons/index.ts';
  import Pod from './Pod.svelte';
  import Tool from './Tool.svelte';

  let {
    title,
    glyph,
    onclose,
    width = 'form',
    children,
  }: {
    title: string;
    glyph?: Snippet;
    onclose?: () => void;
    /** form: a note or a small form; panel: a narrow column. */
    width?: 'form' | 'panel';
    children: Snippet;
  } = $props();
</script>

<Pod shape="panel" label={title}>
  <div class="panel" data-width={width}>
    <header>
      {#if glyph}{@render glyph()}{/if}
      <h2>{title}</h2>
      {#if onclose}<Tool icon={Close} label="Close" side="top" onclick={onclose} />{/if}
    </header>
    <div class="body">{@render children()}</div>
  </div>
</Pod>

<style>
  .panel {
    display: flex;
    flex-direction: column;
    width: min(var(--width-form), calc(100vw - var(--space-8)));
    max-height: min(50vh, 28rem);
  }
  .panel[data-width='panel'] {
    width: min(var(--width-panel), calc(100vw - var(--space-8)));
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
    border-bottom: 1px solid var(--color-border);
    color: var(--color-fg-muted);
  }
  h2 {
    flex: 1;
    margin: 0;
    font: var(--type-label);
    color: var(--color-fg);
  }
  .body {
    overflow: auto;
    padding: var(--space-4) var(--space-6);
  }
</style>
