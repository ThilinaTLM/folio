<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Minus from '@lucide/svelte/icons/minus';
  import { Checkbox as UiCheckbox, CheckboxIndicator } from '@ui-sdk/svelte/checkbox';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    checked = $bindable(),
    disabled = false,
    description,
    name,
    variant = 'default',
    children,
  }: {
    checked?: boolean | 'indeterminate';
    disabled?: boolean;
    /** Secondary line under the label. */
    description?: string;
    name?: string;
    /** `tile`: a full-width tappable card row (guest forms). */
    variant?: 'default' | 'tile';
    children?: Snippet;
  } = $props();
</script>

<label class="control-row" data-variant={variant === 'tile' ? 'tile' : undefined} data-has-description={description ? '' : undefined}>
  <UiCheckbox bind:checked {disabled} {name}>
    <CheckboxIndicator>
      <Icon icon={checked === 'indeterminate' ? Minus : Check} size="sm" strokeWidth={3} />
    </CheckboxIndicator>
  </UiCheckbox>
  <span class="control-text">
    {@render children?.()}
    {#if description}<span class="control-description">{description}</span>{/if}
  </span>
</label>
