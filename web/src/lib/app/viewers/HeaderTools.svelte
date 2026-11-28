<!--
  Registers `tools` (a snippet of Tools taking the size and tooltip side) with the host's header for as long
  as this is mounted. Renders nothing itself. See header.svelte.ts.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { useHeader, type ToolsSnippet } from './header.svelte.ts';

  let { tools }: { tools: ToolsSnippet } = $props();
  const slot = useHeader();
  const entry = {
    get tools() {
      return tools;
    },
  };
  $effect(() => {
    untrack(() => slot?.add(entry));
    return () => untrack(() => slot?.remove(entry));
  });
</script>
