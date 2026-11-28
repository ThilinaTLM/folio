<script lang="ts">
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import ListIcon from '@lucide/svelte/icons/list';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';
  import { usePreference } from '@ui-sdk/svelte/preferences';
  import type { ColorSchemeValue } from '@ui-sdk/core';
  import { Card, SegmentedControl } from '#lib/components/index.ts';
  import SettingsSection from '#lib/app/account/SettingsSection.svelte';
  import { colorScheme, viewPreference } from '#lib/preferences.ts';

  const scheme = usePreference(colorScheme);
  const view = usePreference(viewPreference);
</script>

<SettingsSection title="Appearance" description="Saved in this browser only.">
  <Card>
    <div class="rows">
      <div class="row">
        <div class="text">
          <h3>Color scheme</h3>
          <p>System follows your device. You can also switch from the account menu.</p>
        </div>
        <SegmentedControl
          aria-label="Color scheme"
          value={scheme.current.value}
          onValueChange={(v) => v && colorScheme.set(v as ColorSchemeValue, { reason: 'press' })}
          options={[
            { value: 'system', label: 'System', icon: Monitor },
            { value: 'light', label: 'Light', icon: Sun },
            { value: 'dark', label: 'Dark', icon: Moon },
          ]}
        />
      </div>
      <hr />
      <div class="row">
        <div class="text">
          <h3>Folder view</h3>
          <p>How folders list their contents by default. Each folder can still be switched on the fly.</p>
        </div>
        <SegmentedControl
          aria-label="Default folder view"
          value={view.current.value}
          onValueChange={(v) => v && viewPreference.set(v as 'grid' | 'list', { reason: 'press' })}
          options={[
            { value: 'grid', label: 'Grid', icon: LayoutGrid },
            { value: 'list', label: 'List', icon: ListIcon },
          ]}
        />
      </div>
    </div>
  </Card>
</SettingsSection>

<style>
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-6);
    flex-wrap: wrap;
  }
  .text {
    flex: 1;
    min-width: var(--width-panel); /* text wraps before the control does */
  }
  h3 {
    margin: 0;
    font: var(--type-label);
  }
  p {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  hr {
    width: 100%;
    margin: 0;
    border: 0;
    border-top: 1px solid var(--color-border);
  }
</style>
