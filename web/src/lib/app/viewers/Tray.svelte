<!--
  A soft tray of icon Tools: the window header's mode switch (preview / split / source), a preview's device
  sizes. The current choice is a paper button (`pressed`), never an accent fill.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let { label, children }: { label: string; children: Snippet } = $props();
</script>

<span class="tray" role="group" aria-label={label}>{@render children()}</span>

<style>
  .tray {
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 2px; /* intrinsic: a tight cluster */
    padding: 2px; /* intrinsic: the tray's lip */
    background: var(--color-bg-subtle);
    border-radius: var(--radius);
    box-shadow: inset 0 0 0 1px var(--color-border); /* dark windows are the tray's colour: the hairline keeps it */
  }
  .tray :global(.tool[data-size='sm']) {
    width: calc(var(--control-sm) - 4px); /* intrinsic: fits the tray */
    height: calc(var(--control-sm) - 4px);
  }
  .tray :global(.tool[data-pressed]) {
    color: var(--color-fg);
    background: light-dark(var(--color-surface), var(--color-surface-active));
    box-shadow: 0 0 0 1px var(--color-border); /* a hairline that takes no space */
  }
  /* in the vertical dock (the dock is a row again on phones: canvas.css, 640px) */
  @media (min-width: 641px) {
    :global(.pod[data-orientation='vertical']) .tray {
      flex-direction: column;
    }
  }
</style>
