<script lang="ts">
  import type { HTMLAttributes } from 'svelte/elements';
  import type { Snippet } from 'svelte';
  import Icon, { type IconGlyph } from './Icon.svelte';

  let {
    tone = 'neutral',
    dot = false,
    icon,
    children,
    class: className,
    ...rest
  }: HTMLAttributes<HTMLSpanElement> & {
    tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';
    /** Status dot before the label, no fill. */
    dot?: boolean;
    icon?: IconGlyph;
    children?: Snippet;
  } = $props();
</script>

<span
  data-slot="badge"
  data-tone={tone}
  data-dot={dot ? '' : undefined}
  class={className}
  {...rest}
>
  {#if icon}<Icon {icon} size="sm" />{/if}
  {@render children?.()}
</span>
