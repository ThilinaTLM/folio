<!--
  The floating surface every island is drawn on: a rounded, slightly translucent bar.
    <Pod>…Tools…</Pod>            a row of tools
    <Pod shape="panel">…</Pod>    a taller card (comments, details)
  `tone="accent"` tints it (selection mode).
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    shape = 'bar',
    tone,
    label,
    children,
  }: { shape?: 'bar' | 'panel'; tone?: 'accent'; label?: string; children: Snippet } = $props();
</script>

<div class="pod" data-shape={shape} data-tone={tone} role={shape === 'bar' ? 'toolbar' : 'region'} aria-label={label}>
  {@render children()}
</div>
