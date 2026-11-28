<!--
  Data table. Wrap your own `<thead>/<tbody>` markup; styling is by data attributes so rows stay plain HTML:
    <Table dense>
      <thead><tr><SortHeader label="Name" .../><th data-align="end">Size</th></tr></thead>
      <tbody><tr data-selected><td>…</td><td data-numeric>12 KB</td></tr></tbody>
    </Table>
  Cell attributes: `data-numeric` (right-aligned, tabular), `data-mono` (mono, for IDs/paths), `data-align="end|center"`,
  `data-shrink` (as narrow as its content, no wrap). Row attributes: `data-selected` (or aria-selected="true"), `data-interactive` (hover + pointer).
  `plain` drops the card chrome and separators (file lists with their own row component).
  The header sticks to the top of the scroll area: give the table a height with `maxHeight` or put it in a sized parent.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLTableAttributes } from 'svelte/elements';

  let {
    dense = false,
    maxHeight,
    plain = false,
    children,
    caption,
    class: className,
    ...rest
  }: Omit<HTMLTableAttributes, 'children'> & {
    /** control-sm (28) rows instead of control-md (36). */
    dense?: boolean;
    /** CSS length (e.g. `24rem`, `60dvh`): the table scrolls inside, header stays visible. */
    maxHeight?: string;
    /** No card chrome (border, fill, own scroll area) and no row separators: for lists that bring their own rows and sit on the page. The header sticks to the page scroll. */
    plain?: boolean;
    /** Visually hidden caption naming the table for screen readers. */
    caption?: string;
    children: Snippet;
  } = $props();
</script>

<div data-slot="table-wrap" data-plain={plain ? '' : undefined} style:max-height={maxHeight}>
  <table
    data-slot="table"
    data-dense={dense ? '' : undefined}
    data-plain={plain ? '' : undefined}
    class={className}
    {...rest}
  >
    {#if caption}<caption data-slot="table-caption">{caption}</caption>{/if}
    {@render children()}
  </table>
</div>
