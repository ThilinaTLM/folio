<!--
  Color scheme picker. Default: a System / Light / Dark segmented control (settings, docs).
  `compact`: one icon button that cycles System -> Light -> Dark, for toolbars; its tooltip names the current choice.
-->
<script lang="ts">
  import Monitor from '@lucide/svelte/icons/monitor';
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';
  import { usePreference } from '@ui-sdk/svelte/preferences';
  import { colorScheme } from '#lib/preferences.ts';
  import type { ColorSchemeValue } from '@ui-sdk/core';
  import IconButton from './IconButton.svelte';
  import SegmentedControl from './SegmentedControl.svelte';
  import Tooltip from './Tooltip.svelte';

  let { compact = false }: { compact?: boolean } = $props();

  const state = usePreference(colorScheme);
  const options = [
    { value: 'system', label: 'System', icon: Monitor },
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
  ];

  const current = $derived(options.find((o) => o.value === state.current.value) ?? options[0]);
  const next = $derived(options[(options.indexOf(current) + 1) % options.length]);

  function choose(value: string | null) {
    if (value) colorScheme.set(value as ColorSchemeValue, { reason: 'press' });
  }
</script>

{#if compact}
  <Tooltip text="Color scheme: {current.label}. Switch to {next.label}">
    {#snippet child(props)}
      <IconButton
        {...props}
        icon={current.icon}
        label="Color scheme: {current.label}. Switch to {next.label}"
        onclick={() => choose(next.value)}
      />
    {/snippet}
  </Tooltip>
{:else}
  <SegmentedControl
    aria-label="Color scheme"
    size="sm"
    {options}
    value={state.current.value}
    onValueChange={choose}
  />
{/if}
