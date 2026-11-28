<script lang="ts">
  import { Field as UiField, FieldDescription, FieldError, FieldLabel } from '@ui-sdk/svelte/field';
  import type { Snippet } from 'svelte';

  let {
    label,
    description,
    error,
    name,
    disabled,
    children,
  }: {
    label?: string;
    description?: string;
    /** Server-style error message. Marks the field invalid. */
    error?: string;
    name?: string;
    disabled?: boolean;
    children: Snippet;
  } = $props();
</script>

<UiField {name} {disabled} invalid={error ? true : undefined}>
  {#if label}<FieldLabel>{label}</FieldLabel>{/if}
  {@render children()}
  {#if description}<FieldDescription>{description}</FieldDescription>{/if}
  <FieldError>
    {#snippet children(state)}{error || state.message}{/snippet}
  </FieldError>
</UiField>
