<script lang="ts">
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Icon, { type IconSize } from './Icon.svelte';

  let { size = 'sm', label }: { size?: IconSize; label?: string } = $props();
</script>

<span data-slot="spinner" role={label ? 'status' : undefined}>
  <Icon icon={LoaderCircle} {size} />
  {#if label}<span class="visually-hidden">{label}</span>{/if}
</span>
