<script lang="ts">
  import { Tabs as UiTabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/svelte/tabs';
  import type { Snippet } from 'svelte';
  import Icon, { type IconComponent } from './Icon.svelte';

  let {
    items,
    value = $bindable(),
    variant = 'underline',
    'aria-label': ariaLabel,
    panel,
  }: {
    items: {
      value: string;
      label: string;
      icon?: IconComponent;
      count?: number;
      disabled?: boolean;
    }[];
    value?: string | null;
    /** `underline` for page tabs, `pill` inside panels. */
    variant?: 'underline' | 'pill';
    'aria-label': string;
    /** Renders the panel for the selected tab. Omit to use tabs as pure navigation. */
    panel?: Snippet<[string]>;
  } = $props();

  // Start on the first enabled tab unless the parent binds a value.
  $effect.pre(() => {
    if (value === undefined) value = items.find((i) => !i.disabled)?.value;
  });
</script>

<UiTabs bind:value data-variant={variant}>
  <TabsList aria-label={ariaLabel}>
    {#each items as item (item.value)}
      <TabsTab value={item.value} disabled={item.disabled}>
        {#if item.icon}<Icon icon={item.icon} size="sm" />{/if}
        {item.label}
        {#if item.count !== undefined}<span data-slot="tab-count">{item.count}</span>{/if}
      </TabsTab>
    {/each}
  </TabsList>
  {#if panel}
    {#each items as item (item.value)}
      <TabsPanel value={item.value}>{@render panel(item.value)}</TabsPanel>
    {/each}
  {/if}
</UiTabs>
