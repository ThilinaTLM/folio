<script lang="ts">
  import Shell from '#lib/app/Shell.svelte';

  let { children } = $props();
</script>

<Shell>{@render children()}</Shell>
