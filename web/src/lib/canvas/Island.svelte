<!--
  Places its content in a stage slot while mounted (see stage.svelte.ts). Wrap it in `{#if}` to make the
  island appear only when it's needed; it animates in and out from its edge.
    <Island at="br" id="dock"><Pod orientation="vertical">…tools…</Pod></Island>
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { stage, type Slot } from './stage.svelte.ts';

  let {
    at,
    id,
    order = 0,
    steady = false,
    children,
  }: { at: Slot; id: string; order?: number; steady?: boolean; children: Snippet } = $props();

  $effect(() => {
    const entry = { slot: at, id, order, steady, render: children };
    return untrack(() => stage.place(entry));
  });
</script>
