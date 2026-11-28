<script lang="ts">
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { Button as UiButton } from '@ui-sdk/svelte/button';
  import type { ComponentProps, Snippet } from 'svelte';
  import Icon, { type IconComponent } from './Icon.svelte';

  type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-solid';
  type Common = Omit<ComponentProps<typeof UiButton>, 'children' | 'render' | 'onclick'> & {
    /** Any return value is fine; a returned promise shows the loading state. */
    onclick?: (event: MouseEvent) => unknown;
    /** One primary per view. `danger` is the tinted destructive button; `danger-solid` is for confirmation dialogs. */
    variant?: Variant;
    size?: 'sm' | 'md';
    /** Leading icon. */
    icon?: IconComponent;
    /** Trailing icon. */
    iconEnd?: IconComponent;
    /** Static loading state: shows a spinner and ignores presses. Async onclick handlers show it automatically. */
    loading?: boolean;
    /** Native button type. Defaults to 'button' (never submits by accident); use 'submit' for the form's primary action. Ignored when `href` is set. */
    type?: 'button' | 'submit' | 'reset';
    /** id of a `<form>` to submit/reset from outside it (e.g. a dialog footer button for a form in the body). */
    form?: string;
    /** Renders an `<a>` with the same look. */
    href?: string;
    target?: string;
    rel?: string;
  };
  type Props =
    | (Common & { iconOnly?: false; children?: Snippet })
    | (Common & { iconOnly: true; icon: IconComponent; 'aria-label': string });

  let {
    variant = 'secondary',
    size = 'md',
    icon,
    iconEnd,
    iconOnly = false,
    loading = false,
    href,
    target,
    rel,
    disabled,
    children,
    ...rest
  }: Props & { children?: Snippet } = $props();

  const shared = $derived({
    'data-variant': variant,
    'data-size': size,
    'data-icon-only': iconOnly ? '' : undefined,
    'data-loading': loading ? '' : undefined,
    'aria-busy': loading ? ('true' as const) : undefined,
    disabled: Boolean(disabled || loading),
    focusableWhenDisabled: loading || undefined,
  });
</script>

{#snippet inner()}
  <LoaderCircle data-slot="button-spinner" aria-hidden="true" />
  <span data-slot="button-content">
    {#if icon}<Icon {icon} size="sm" />{/if}
    {#if !iconOnly}{@render children?.()}{/if}
    {#if iconEnd && !iconOnly}<Icon
        icon={iconEnd}
        size="sm"
      />{/if}
  </span>
{/snippet}

{#if href}
  <UiButton {...shared} {...rest}>
    {#snippet render({ props })}
      <a {...props} {href} {target} {rel}>{@render inner()}</a>
    {/snippet}
  </UiButton>
{:else}
  <UiButton {...shared} {...rest}>{@render inner()}</UiButton>
{/if}
