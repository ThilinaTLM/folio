<script lang="ts">
  import { Close, Search } from '#lib/icons/index.ts';
  import { Input, InputClear, InputGroup } from '@ui-sdk/svelte/input';
  import Icon from './Icon.svelte';

  let {
    value = $bindable(''),
    placeholder = 'Search',
    size = 'md',
    label = 'Search',
    class: className,
    ...rest
  }: {
    value?: string;
    placeholder?: string;
    size?: 'sm' | 'md';
    /** Accessible name (there is no visible label). */
    label?: string;
    class?: string;
    disabled?: boolean;
    name?: string;
  } = $props();
</script>

<InputGroup data-search="" data-size={size} class={className}>
  <span data-slot="input-adornment"><Icon icon={Search} size="sm" /></span>
  <Input bind:value type="search" aria-label={label} {placeholder} {...rest} />
  <InputClear aria-label="Clear search"><Icon icon={Close} size="sm" /></InputClear>
</InputGroup>
