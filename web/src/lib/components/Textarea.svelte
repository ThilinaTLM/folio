<script lang="ts">
  import { Textarea as UiTextarea } from '@ui-sdk/svelte/textarea';
  import type { HTMLTextareaAttributes } from 'svelte/elements';
  import Field from './Field.svelte';

  /** DOM attribute types allow `null`; ui-sdk's do not. */
  type NoNull<T> = { [K in keyof T]: Exclude<T[K], null> };

  let {
    label,
    description,
    error,
    name,
    value = $bindable(),
    ref = $bindable(null),
    ...rest
  }: Omit<NoNull<HTMLTextareaAttributes>, 'value' | 'defaultValue' | 'children' | 'name'> & {
    label?: string;
    description?: string;
    error?: string;
    name?: string;
    readOnly?: boolean;
    value?: string;
    /** The native element (`bind:ref`), e.g. to focus it. */
    ref?: HTMLTextAreaElement | null;
    /** Grow with the text (bound it with CSS min/max-height). */
    autoResize?: boolean;
    submitShortcut?: 'enter' | 'mod+enter';
    onSubmit?: (value: string) => void;
  } = $props();
</script>

<Field {label} {description} {error} {name} disabled={rest.disabled}>
  <UiTextarea bind:value {...rest}>
    {#snippet render({ props })}<textarea bind:this={ref} {...props}></textarea>{/snippet}
  </UiTextarea>
</Field>
