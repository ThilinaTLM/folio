<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Button from './Button.svelte';
  import type { IconComponent } from './Icon.svelte';

  /** DOM attribute types allow `null`; ui-sdk's do not. */
  type NoNull<T> = { [K in keyof T]: Exclude<T[K], null> };

  let {
    icon,
    label,
    variant = 'ghost',
    size = 'md',
    ...rest
  }: Omit<NoNull<HTMLButtonAttributes>, 'onclick' | 'children' | 'aria-label'> & {
    icon: IconComponent;
    /** Required: icon-only buttons have no visible text. It becomes the aria-label. */
    label: string;
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-solid';
    size?: 'sm' | 'md';
    loading?: boolean;
    href?: string;
    /** Any return value is fine; a returned promise shows the loading state. */
    onclick?: (event: MouseEvent) => unknown;
  } = $props();
</script>

<Button {...rest} {variant} {size} {icon} iconOnly aria-label={label} />
