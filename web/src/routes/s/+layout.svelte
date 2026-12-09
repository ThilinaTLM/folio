<!-- Public share routes: no app chrome. Tokens must not leak through Referer (docs/architecture/security.md). -->
<script lang="ts">
  // The file tools in the share bar are canvas Tools (lib/canvas/Tool.svelte): they need its styles here too.
  import '#lib/styles/canvas.css';

  let { children } = $props();
</script>

<svelte:head>
  <meta name="referrer" content="no-referrer" />
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{@render children()}
