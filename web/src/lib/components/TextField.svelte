<script lang="ts">
  import { Close } from '#lib/icons/index.ts';
  import { Input, InputClear, InputGroup } from '@ui-sdk/svelte/input';
  import type { Snippet } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Field from './Field.svelte';
  import Icon, { type IconGlyph } from './Icon.svelte';
  import Textarea from './Textarea.svelte';

  /** DOM attribute types allow `null`; ui-sdk's do not. */
  type NoNull<T> = { [K in keyof T]: Exclude<T[K], null> };

  let {
    label,
    description,
    error,
    icon,
    trailing,
    multiline = false,
    clearable = false,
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
    /** Leading icon (lib/icons). */
    icon?: IconGlyph;
    /** Trailing slot, e.g. a `<Kbd>` or a unit. */
    trailing?: Snippet;
    /** Shorthand for `<Textarea>`. */
    multiline?: boolean;
    /** Shows a clear button while the field has text. */
    clearable?: boolean;
    size?: 'sm' | 'md';
    value?: string;
    /** The native element (`bind:ref`), e.g. to focus it. */
    ref?: HTMLInputElement | null;
    name?: string;
    readOnly?: boolean;
    rows?: number;
    class?: string;
  } = $props();
</script>

{#if multiline}
  <Textarea
    {label}
    {description}
    {error}
    {name}
    class={className}
    bind:value
    bind:ref={ref as unknown as HTMLTextAreaElement | null}
    {...rest as object}
  />
{:else}
  <Field {label} {description} {error} {name} disabled={rest.disabled}>
    <InputGroup data-size={size} class={className}>
      {#if icon}<span data-slot="input-adornment"><Icon {icon} size="sm" /></span>{/if}
      <Input bind:value {...rest}>
        {#snippet render({ props })}<input bind:this={ref} {...props} />{/snippet}
      </Input>
      {#if clearable}
        <InputClear aria-label="Clear"><Icon icon={Close} size="sm" /></InputClear>
      {/if}
      {#if trailing}<span data-slot="input-adornment" data-end>{@render trailing()}</span>{/if}
    </InputGroup>
  </Field>
{/if}
