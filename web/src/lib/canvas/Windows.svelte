<!--
  Renders every open window (wm.svelte.ts), the snap preview while dragging, and the minimised windows (an island
  in the bottom right, beside the zoom bar). Mount once, in routes/(app)/+layout.svelte.
-->
<script lang="ts">
  import { Icon } from '#lib/components/index.ts';
  import ItemIcon from '#lib/app/ItemIcon.svelte';
  import Island from './Island.svelte';
  import Pod from './Pod.svelte';
  import Tool from './Tool.svelte';
  import { resolveView } from './views.ts';
  import WindowFrame from './WindowFrame.svelte';
  import { wm, type Win } from './wm.svelte.ts';

  const preview = $derived(
    wm.preview ? wm.frame({ state: wm.preview, rect: { x: 0, y: 0, w: 0, h: 0 } } as Win) : null,
  );
  const docked = $derived(wm.minimized.map((w) => ({ w, v: resolveView(w.href) })));
</script>

<!-- one stacking context: windows raise among themselves, always under the islands and menus -->
<div class="windows">
  {#each wm.windows as win (win.id)}
    <WindowFrame {win} />
  {/each}
  {#if preview}
    <div
      class="snap"
      style:left="{preview.x}px"
      style:top="{preview.y}px"
      style:width="{preview.w}px"
      style:height="{preview.h}px"
    ></div>
  {/if}
</div>

{#if docked.length}
  <Island at="br" id="dock-windows" order={2}>
    <Pod label="Minimised windows (tray)">
      {#each docked as { w, v } (w.id)}
        {#if v?.type === 'window'}
          <Tool label={v.title} hint="Bring it back" side="top" onclick={() => wm.focus(w.id)}>
            {#snippet glyph()}
              {#if v.item}<ItemIcon item={v.item} size={20} />{:else if v.icon}<Icon
                  icon={v.icon}
                  size="md"
                />{/if}
            {/snippet}
          </Tool>
        {/if}
      {/each}
    </Pod>
  </Island>
{/if}

<style>
  .windows {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-sticky) - 1);
    pointer-events: none;
  }
  .windows > :global(*) {
    pointer-events: auto;
  }
  .snap {
    position: fixed;
    z-index: 100000;
    background: color-mix(in oklab, var(--color-accent) 12%, transparent);
    border: 2px dashed var(--color-accent);
    border-radius: var(--radius);
    pointer-events: none;
    transition: all var(--duration-fast) var(--ease-standard);
  }
</style>
