<!--
  Data table. Wrap your own `<thead>/<tbody>` markup; styling is by data attributes so rows stay plain HTML:
    <Table dense aria-label="Users">
      <thead><tr><th>Name</th><th data-align="end">Size</th></tr></thead>
      <tbody><tr><td>…</td><td data-align="end" data-muted>12 KB</td></tr></tbody>
    </Table>
  Cell attributes: `data-mono` (mono, for IDs/paths), `data-muted` (secondary text), `data-align="end"`.
  The header sticks to the top of the scroll area.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLTableAttributes } from 'svelte/elements';

  let {
    dense = false,
    children,
    class: className,
    ...rest
  }: Omit<HTMLTableAttributes, 'children'> & {
    /** control-sm (28) rows instead of control-md (36). */
    dense?: boolean;
    children: Snippet;
  } = $props();
</script>

<div data-slot="table-wrap">
  <table data-slot="table" data-dense={dense ? '' : undefined} class={className} {...rest}>
    {@render children()}
  </table>
</div>
