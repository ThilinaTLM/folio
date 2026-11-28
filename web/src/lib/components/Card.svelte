<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let {
    padding = 'card',
    children,
    class: className,
    ...rest
  }: HTMLAttributes<HTMLDivElement> & {
    /** `card` = --space-4 (default), `panel` = --space-6 (auth card, guest panels). */
    padding?: 'card' | 'panel';
    children?: Snippet;
  } = $props();
</script>

<div data-slot="card" data-padding={padding} class={className} {...rest}>
  {@render children?.()}
</div>
