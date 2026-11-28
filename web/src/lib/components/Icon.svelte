<script module lang="ts">
  import type { LucideProps } from '@lucide/svelte';
  import type { Component } from 'svelte';

  /** A Lucide icon component (`import Plus from '@lucide/svelte/icons/plus'`). */
  export type IconComponent = Component<LucideProps>;
  export type IconSize = 'sm' | 'md';
</script>

<script lang="ts">
  let {
    icon: Glyph,
    size = 'sm',
    label,
    class: className,
    ...rest
  }: {
    icon: IconComponent;
    /** sm = --icon-sm (16, in controls and rows); md = --icon-md (20, standalone). */
    size?: IconSize;
    /** Accessible name. Without one the icon is decorative (aria-hidden). */
    label?: string;
    class?: string;
  } & Omit<LucideProps, 'size' | 'strokeWidth'> = $props();
</script>

<Glyph
  data-slot="icon"
  data-size={size}
  strokeWidth={1.75}
  aria-hidden={label ? undefined : 'true'}
  aria-label={label}
  role={label ? 'img' : undefined}
  class={className}
  {...rest}
/>
