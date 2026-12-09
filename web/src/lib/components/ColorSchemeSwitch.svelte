<!-- Color scheme picker: a System / Light / Dark segmented control (public pages, docs); `compact` shows icons only. -->
<script lang="ts">
  import { Monitor, Moon, Sun } from '#lib/icons/index.ts';
  import { usePreference } from '@ui-sdk/svelte/preferences';
  import { colorScheme } from '#lib/preferences.ts';
  import type { ColorSchemeValue } from '@ui-sdk/core';
  import SegmentedControl from './SegmentedControl.svelte';

  let { compact = false }: { compact?: boolean } = $props();

  const state = usePreference(colorScheme);
  const options = [
    { value: 'system', label: 'System', icon: Monitor },
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
  ];

  function choose(value: string | null) {
    if (value) colorScheme.set(value as ColorSchemeValue, { reason: 'press' });
  }
</script>

<SegmentedControl
  aria-label="Color scheme"
  size="sm"
  iconOnly={compact}
  {options}
  value={state.current.value}
  onValueChange={choose}
/>
