<script lang="ts">
  import { Radio, RadioGroup as UiRadioGroup, RadioIndicator } from '@ui-sdk/svelte/radio';
  import Field from './Field.svelte';

  let {
    label,
    description,
    error,
    options,
    value = $bindable(),
    orientation = 'vertical',
    disabled = false,
    variant = 'default',
    'aria-labelledby': labelledby,
    name,
  }: {
    label?: string;
    description?: string;
    error?: string;
    options: { value: string; label: string; description?: string; disabled?: boolean }[];
    value?: string | null;
    orientation?: 'vertical' | 'horizontal';
    disabled?: boolean;
    /** `tile`: each option is a full-width tappable card row. */
    variant?: 'default' | 'tile';
    name?: string;
    /** Names the group when there is no `label` (e.g. the id of a question heading). */
    'aria-labelledby'?: string;
  } = $props();
</script>

<Field {label} {description} {error} {name} {disabled}>
  <UiRadioGroup
    bind:value
    aria-labelledby={labelledby}
    data-orientation={orientation}
    data-variant={variant === 'tile' ? 'tile' : undefined}
  >
    {#each options as option (option.value)}
      <label
        class="control-row"
        data-variant={variant === 'tile' ? 'tile' : undefined}
        data-has-description={option.description ? '' : undefined}
      >
        <Radio value={option.value} disabled={option.disabled}><RadioIndicator /></Radio>
        <span class="control-text">
          {option.label}
          {#if option.description}<span class="control-description">{option.description}</span>{/if}
        </span>
      </label>
    {/each}
  </UiRadioGroup>
</Field>
