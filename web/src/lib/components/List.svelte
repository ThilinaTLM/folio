<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let {
    children,
    class: className,
    ...rest
  }: HTMLAttributes<HTMLUListElement> & { children: Snippet } = $props();
</script>

<ul role="list" data-slot="list" class={className} {...rest}>{@render children()}</ul>
