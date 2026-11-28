<script lang="ts">
  import { Input, InputGroup } from '@ui-sdk/svelte/input';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Field from './Field.svelte';

  /** DOM attribute types allow `null`; ui-sdk's do not. */
  type NoNull<T> = { [K in keyof T]: Exclude<T[K], null> };

  let {
    label,
    description,
    error,
    size = 'md',
    value = $bindable(),
    ref = $bindable(null),
    name,
    class: className,
    ...rest
  }: Omit<
    NoNull<HTMLInputAttributes>,
    'value' | 'defaultValue' | 'size' | 'children' | 'class' | 'name'
  > & {
    label?: string;
    description?: string;
    error?: string;
    size?: 'sm' | 'md';
    value?: string;
    /** The native element (`bind:ref`), e.g. to focus it. */
    ref?: HTMLInputElement | null;
    name?: string;
    readOnly?: boolean;
    class?: string;
  } = $props();
</script>

<Field {label} {description} {error} {name} disabled={rest.disabled}>
  <InputGroup data-size={size} class={className}>
    <Input bind:value {...rest}>
      {#snippet render({ props })}<input bind:this={ref} {...props} />{/snippet}
    </Input>
  </InputGroup>
</Field>
