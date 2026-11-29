<!--
  The floating surface every island is drawn on: a solid bar, a tab on the window's edge.
    <Pod>…Tools…</Pod>            a row of tools
    <Pod shape="panel">…</Pod>    a taller card (README, details)
    <Pod orientation="vertical">  a column of tools (the dock, bottom left); a row again on phones
  `tone="accent"` tints it (selection mode).
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    shape = 'bar',
    orientation = 'horizontal',
    tone,
    label,
    children,
  }: {
    shape?: 'bar' | 'panel';
    orientation?: 'horizontal' | 'vertical';
    tone?: 'accent';
    label?: string;
    children: Snippet;
  } = $props();
</script>

<div
  class="pod"
  data-shape={shape}
  data-orientation={shape === 'bar' ? orientation : undefined}
  data-tone={tone}
  role={shape === 'bar' ? 'toolbar' : 'region'}
  aria-orientation={shape === 'bar' ? orientation : undefined}
  aria-label={label}
>
  {@render children()}
</div>
