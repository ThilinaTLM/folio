<script module lang="ts">
  import type { Glyph } from '#lib/icons/index.ts';

  /** A glyph from Folio's icon set (`import { Plus } from '#lib/icons/index.ts'`). */
  export type IconGlyph = Glyph;
  export type IconSize = 'sm' | 'md';
</script>

<script lang="ts">
  import type { SVGAttributes } from 'svelte/elements';

  let {
    icon,
    size = 'sm',
    label,
    class: className,
    ...rest
  }: {
    icon: IconGlyph;
    /** sm = --icon-sm (16, in controls and rows); md = --icon-md (20, standalone). */
    size?: IconSize;
    /** Accessible name. Without one the icon is decorative (aria-hidden). */
    label?: string;
    class?: string;
  } & Omit<SVGAttributes<SVGSVGElement>, 'class'> = $props();
</script>

<!-- The glyph bodies are static strings from lib/icons, never user input. -->
<svg
  data-slot="icon"
  data-size={size}
  data-glyph={icon.name}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.75"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden={label ? undefined : 'true'}
  aria-label={label}
  role={label ? 'img' : undefined}
  class={className}
  {...rest}
>{@html icon.body}</svg>
