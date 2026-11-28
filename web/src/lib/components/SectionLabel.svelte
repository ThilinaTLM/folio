<!--
  Small label above a group of rows or a section ("Pinned", "Folders", "Files"). Caption type in the subtle
  color, sentence case: hierarchy comes from color and spacing, not from a new uppercase type style.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let {
    as = 'h2',
    children,
    ...rest
  }: HTMLAttributes<HTMLElement> & {
    /** Heading level or `div` when it must not appear in the outline. */
    as?: 'h2' | 'h3' | 'h4' | 'div';
    children: Snippet;
  } = $props();
</script>

<svelte:element this={as} data-slot="section-label" {...rest}>{@render children()}</svelte:element>
