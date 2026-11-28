<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';
  import type { Snippet } from 'svelte';

  let {
    attached = true,
    label,
    children,
    class: className,
    ...rest
  }: HTMLAttributes<HTMLDivElement> & {
    /** Join the buttons into one segmented block. Otherwise they only share a gap. */
    attached?: boolean;
    label?: string;
    children: Snippet;
  } = $props();
</script>

<div
  role="group"
  aria-label={label}
  data-slot="button-group"
  data-attached={attached ? '' : undefined}
  class={className}
  {...rest}
>
  {@render children()}
</div>
