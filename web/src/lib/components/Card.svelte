<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let {
    interactive = false,
    href,
    padding = 'card',
    children,
    class: className,
    ...rest
  }: HTMLAttributes<HTMLElement> & {
    /** Hover lifts the card. Implied by `href`. */
    interactive?: boolean;
    /** Renders an `<a>`. */
    href?: string;
    /** `card` = --space-4 (default), `panel` = --space-6 (auth card, guest panels), `none` for edge-to-edge content. */
    padding?: 'card' | 'panel' | 'none';
    children?: Snippet;
  } = $props();
</script>

<svelte:element
  this={href ? 'a' : 'div'}
  {href}
  data-slot="card"
  data-interactive={interactive || href ? '' : undefined}
  data-padding={padding}
  class={className}
  {...rest}
>
  {@render children?.()}
</svelte:element>
