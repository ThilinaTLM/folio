<script lang="ts">
  import { Switch as UiSwitch, SwitchThumb } from '@ui-sdk/svelte/switch';
  import type { Snippet } from 'svelte';

  let {
    checked = $bindable(),
    disabled = false,
    description,
    name,
    children,
  }: {
    checked?: boolean;
    disabled?: boolean;
    description?: string;
    name?: string;
    children?: Snippet;
  } = $props();
</script>

<label class="control-row" data-has-description={description ? '' : undefined}>
  <UiSwitch bind:checked {disabled} {name}><SwitchThumb /></UiSwitch>
  <span class="control-text">
    {@render children?.()}
    {#if description}<span class="control-description">{description}</span>{/if}
  </span>
</label>
