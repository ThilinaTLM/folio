<!--
  Tooltip. Two ways to use it:
    <Tooltip text="Download">…trigger content…</Tooltip>   renders its own (unstyled or `variant`) trigger button
    <Tooltip text="Download" shortcut="mod+d">
      {#snippet child(props)}<IconButton {...props} icon={Download} label="Download" />{/snippet}
    </Tooltip>                                              wraps an existing trigger: spread `props` on it
  Icon-only buttons should use the `child` form so they keep their own look and behavior.
-->
<script lang="ts">
  import {
    Tooltip as UiTooltip,
    TooltipContent,
    TooltipShortcut,
    TooltipTrigger,
  } from '@ui-sdk/svelte/tooltip';
  import type { Snippet } from 'svelte';

  let {
    text,
    shortcut,
    side = 'top',
    delay = 350,
    variant,
    size = 'md',
    iconOnly = false,
    'aria-label': ariaLabel,
    child,
    children,
  }: {
    text: string;
    /** Key hint, e.g. `mod+k`. */
    shortcut?: string;
    side?: 'top' | 'bottom' | 'left' | 'right';
    delay?: number;
    /** Gives the built-in trigger a button look. Without it the trigger is an unstyled inline button. */
    variant?: 'primary' | 'secondary' | 'ghost';
    size?: 'sm' | 'md';
    iconOnly?: boolean;
    'aria-label'?: string;
    /** Wrap your own trigger element or component: receives the props to spread on it. */
    child?: Snippet<[Record<string, unknown>]>;
    /** Built-in trigger content (when `child` is not used). */
    children?: Snippet;
  } = $props();
</script>

<UiTooltip {delay} {shortcut}>
  {#if child}
    <TooltipTrigger>
      {#snippet render({ props })}{@render child(props)}{/snippet}
    </TooltipTrigger>
  {:else}
    <TooltipTrigger
      data-variant={variant}
      data-size={size}
      data-icon-only={iconOnly ? '' : undefined}
      aria-label={ariaLabel}
    >
      <span data-slot="button-content">{@render children?.()}</span>
    </TooltipTrigger>
  {/if}
  <TooltipContent {side} sideOffset={8}>
    {text}
    {#if shortcut}<TooltipShortcut />{/if}
  </TooltipContent>
</UiTooltip>
