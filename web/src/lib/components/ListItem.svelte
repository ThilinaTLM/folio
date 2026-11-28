<!-- A link row in a `<List>`: the selected row is the current page. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    href,
    selected = false,
    leading,
    children,
  }: {
    href: string;
    selected?: boolean;
    /** Leading slot: an icon. */
    leading?: Snippet;
    children: Snippet;
  } = $props();
</script>

<li>
  <a
    {href}
    data-slot="list-item"
    data-selected={selected ? '' : undefined}
    aria-current={selected ? 'page' : undefined}
  >
    {#if leading}<span data-slot="list-item-leading">{@render leading()}</span>{/if}
    <span data-slot="list-item-label">{@render children()}</span>
  </a>
</li>
