<script lang="ts">
  import {
    SegmentedControl as UiSegmentedControl,
    SegmentedControlIndicator,
    SegmentedControlItem,
  } from '@ui-sdk/svelte/segmented-control';
  import Icon, { type IconComponent } from './Icon.svelte';

  let {
    options,
    value = $bindable(),
    size = 'md',
    'aria-label': ariaLabel,
    onValueChange,
  }: {
    options: { value: string; label?: string; icon?: IconComponent; disabled?: boolean }[];
    value?: string | null;
    size?: 'sm' | 'md';
    /** Required: the control has no visible label of its own. */
    'aria-label': string;
    onValueChange?: (value: string | null) => void;
  } = $props();
</script>

<UiSegmentedControl aria-label={ariaLabel} bind:value {onValueChange} data-size={size}>
  <SegmentedControlIndicator />
  {#each options as option (option.value)}
    <SegmentedControlItem
      value={option.value}
      disabled={option.disabled}
      aria-label={option.label ? undefined : option.value}
    >
      {#if option.icon}<Icon icon={option.icon} size="sm" />{/if}
      {#if option.label}{option.label}{/if}
    </SegmentedControlItem>
  {/each}
</UiSegmentedControl>
