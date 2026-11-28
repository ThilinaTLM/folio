<script lang="ts">
  import { Separator as UiSeparator } from '@ui-sdk/svelte/separator';

  let { orientation = 'horizontal' }: { orientation?: 'horizontal' | 'vertical' } = $props();
</script>

<UiSeparator {orientation} />
