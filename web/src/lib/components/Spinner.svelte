<script lang="ts">
  import { Loader } from '#lib/icons/index.ts';
  import Icon, { type IconSize } from './Icon.svelte';

  let { size = 'sm', label }: { size?: IconSize; label?: string } = $props();
</script>

<span data-slot="spinner" role={label ? 'status' : undefined}>
  <Icon icon={Loader} {size} />
  {#if label}<span class="visually-hidden">{label}</span>{/if}
</span>
