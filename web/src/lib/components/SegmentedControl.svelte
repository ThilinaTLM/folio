<script lang="ts">
  import {
    SegmentedControl as UiSegmentedControl,
    SegmentedControlIndicator,
    SegmentedControlItem,
  } from '@ui-sdk/svelte/segmented-control';
  import Icon, { type IconGlyph } from './Icon.svelte';

  let {
    options,
    value = $bindable(),
    size = 'md',
    iconOnly = false,
    'aria-label': ariaLabel,
    onValueChange,
  }: {
    options: { value: string; label?: string; icon?: IconGlyph; disabled?: boolean }[];
    value?: string | null;
    size?: 'sm' | 'md';
    /** Show only the icons; each label becomes the item's accessible name and tooltip. */
    iconOnly?: boolean;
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
      aria-label={option.label && !iconOnly ? undefined : (option.label ?? option.value)}
      title={iconOnly ? option.label : undefined}
    >
      {#if option.icon}<Icon icon={option.icon} size="sm" />{/if}
      {#if option.label && !iconOnly}{option.label}{/if}
    </SegmentedControlItem>
  {/each}
</UiSegmentedControl>
