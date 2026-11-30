<!-- Public share routes: no app chrome. Tokens must not leak through Referer (docs/architecture/security.md). -->
<script lang="ts">
  let { children } = $props();
</script>

<svelte:head>
  <meta name="referrer" content="no-referrer" />
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{@render children()}
