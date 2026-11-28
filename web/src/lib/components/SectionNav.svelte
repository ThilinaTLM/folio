<!--
  Vertical list of links for a section of the app (settings, design docs): a `nav` landmark around List + ListItem.
  `current` is the active href. With `responsive` the list becomes a horizontal scrolling row on narrow screens.
-->
<script lang="ts">
  import Icon, { type IconComponent } from './Icon.svelte';
  import List from './List.svelte';
  import ListItem from './ListItem.svelte';

  let {
    items,
    current,
    responsive = false,
    'aria-label': ariaLabel,
  }: {
    items: readonly { readonly href: string; readonly label: string; readonly icon?: IconComponent }[];
    /** href of the active item. */
    current?: string;
    responsive?: boolean;
    'aria-label': string;
  } = $props();
</script>

<nav data-slot="section-nav" data-responsive={responsive ? '' : undefined} aria-label={ariaLabel}>
  <List>
    {#each items as item (item.href)}
      <ListItem href={item.href} selected={current === item.href}>
        {#snippet leading()}{#if item.icon}<Icon icon={item.icon} size="sm" />{/if}{/snippet}
        {item.label}
      </ListItem>
    {/each}
  </List>
</nav>
