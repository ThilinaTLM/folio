<!--
  Tabs of icon Tools in a window header: the mode switch (preview / split / source), a preview's device sizes.
  No box around them: the current one is in full ink with a short accent line on the header's bottom edge,
  the others are quiet.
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
  }
  .tray :global(.tool) {
    color: var(--color-fg-subtle);
  }
  .tray :global(.tool:hover) {
    color: var(--color-fg);
  }
  .tray :global(.tool[data-pressed]) {
    color: var(--color-fg);
    background: transparent;
  }
  /* the tab line: sits on the header's hairline (the header pads its tools by --space-1) */
  .tray :global(.tool[data-pressed])::after {
    content: '';
    position: absolute;
    inset-inline: 25%;
    bottom: calc(-1 * var(--space-1) - 1px);
    height: 2px;
    border-radius: var(--radius-full);
    background: var(--color-accent);
  }
  /* in the vertical dock (phones): no edge to sit on, so the line goes */
  :global(.pod) .tray :global(.tool[data-pressed])::after {
    content: none;
  }
  :global(.pod) .tray :global(.tool[data-pressed]) {
    background: var(--color-surface-active);
  }
  @media (min-width: 641px) {
    :global(.pod[data-orientation='vertical']) .tray {
      flex-direction: column;
    }
  }
</style>
