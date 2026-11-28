<!-- Keyboard hint: literal key text, e.g. `<Kbd>esc</Kbd>` or `<Kbd>{displayKey('mod+k')}</Kbd>`. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let { children, ...rest }: HTMLAttributes<HTMLElement> & { children: Snippet } = $props();
</script>

<kbd data-slot="kbd" {...rest}>{@render children()}</kbd>
