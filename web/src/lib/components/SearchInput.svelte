<script lang="ts">
  import Search from '@lucide/svelte/icons/search';
  import X from '@lucide/svelte/icons/x';
  import { Input, InputClear, InputGroup } from '@ui-sdk/svelte/input';
  import { useShortcutHint } from '@ui-sdk/svelte/shortcuts';
  import Icon from './Icon.svelte';
  import Kbd from './Kbd.svelte';

  let {
    value = $bindable(''),
    placeholder = 'Search',
    shortcut,
    size = 'md',
    label = 'Search',
    class: className,
    ...rest
  }: {
    value?: string;
    placeholder?: string;
    /** Shows the key hint while empty, e.g. `mod+k` renders as ⌘K / Ctrl K. Does not bind the key. */
    shortcut?: string;
    size?: 'sm' | 'md';
    /** Accessible name (there is no visible label). */
    label?: string;
    class?: string;
    disabled?: boolean;
    name?: string;
  } = $props();

  const hint = useShortcutHint(() => shortcut ?? '');
</script>

<InputGroup data-search="" data-size={size} class={className}>
  <span data-slot="input-adornment"><Icon icon={Search} size="sm" /></span>
  <Input
    bind:value
    type="search"
    aria-label={label}
    aria-keyshortcuts={hint.ariaKeyshortcuts}
    {placeholder}
    {...rest}
  />
  <InputClear aria-label="Clear search"><Icon icon={X} size="sm" /></InputClear>
  {#if shortcut}
    <span data-slot="input-adornment" data-end data-hide-filled><Kbd>{hint.text}</Kbd></span>
  {/if}
</InputGroup>
