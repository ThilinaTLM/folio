<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import {
    Select as UiSelect,
    SelectContent,
    SelectItem,
    SelectItemIndicator,
    SelectTrigger,
    SelectValue,
  } from '@ui-sdk/svelte/select';
  import Field from './Field.svelte';
  import Icon from './Icon.svelte';

  let {
    label,
    description,
    error,
    options,
    value = $bindable(),
    placeholder = 'Choose…',
    disabled = false,
    size = 'md',
    name,
    'aria-label': ariaLabel,
  }: {
    label?: string;
    description?: string;
    error?: string;
    options: { value: string; label: string; disabled?: boolean }[];
    value?: string | null;
    placeholder?: string;
    disabled?: boolean;
    size?: 'sm' | 'md';
    name?: string;
    'aria-label'?: string;
  } = $props();
</script>

<Field {label} {description} {error} {name} {disabled}>
  <UiSelect items={options} bind:value>
    <SelectTrigger data-size={size} aria-label={label ? undefined : ariaLabel}>
      <SelectValue {placeholder} />
      <Icon icon={ChevronDown} size="sm" data-caret />
    </SelectTrigger>
    <SelectContent>
      {#each options as option (option.value)}
        <SelectItem value={option.value} disabled={option.disabled}>
          {option.label}
          <SelectItemIndicator><Icon icon={Check} size="sm" /></SelectItemIndicator>
        </SelectItem>
      {/each}
    </SelectContent>
  </UiSelect>
</Field>
