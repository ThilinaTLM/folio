<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import {
    Combobox as UiCombobox,
    ComboboxContent,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxItemIndicator,
    ComboboxList,
    ComboboxTrigger,
  } from '@ui-sdk/svelte/combobox';
  import { InputGroup } from '@ui-sdk/svelte/input';
  import Field from './Field.svelte';
  import Icon from './Icon.svelte';

  let {
    label,
    description,
    error,
    options,
    value = $bindable(),
    placeholder = 'Search…',
    emptyText = 'Nothing found.',
    disabled = false,
    name,
  }: {
    label?: string;
    description?: string;
    error?: string;
    options: { value: string; label: string; disabled?: boolean }[];
    value?: string | null;
    placeholder?: string;
    emptyText?: string;
    disabled?: boolean;
    name?: string;
  } = $props();
</script>

<Field {label} {description} {error} {name} {disabled}>
  <UiCombobox bind:value>
    <InputGroup>
      <ComboboxInput {placeholder} />
      <ComboboxTrigger aria-label="Show options"
        ><Icon icon={ChevronDown} size="md" /></ComboboxTrigger
      >
    </InputGroup>
    <ComboboxContent>
      <ComboboxEmpty>{emptyText}</ComboboxEmpty>
      <ComboboxList>
        {#each options as option (option.value)}
          <ComboboxItem value={option.value} label={option.label} disabled={option.disabled}>
            {option.label}
            <ComboboxItemIndicator><Icon icon={Check} size="sm" /></ComboboxItemIndicator>
          </ComboboxItem>
        {/each}
      </ComboboxList>
    </ComboboxContent>
  </UiCombobox>
</Field>
