<script lang="ts">
  import { Close } from '#lib/icons/index.ts';
  import {
    Dialog as UiDialog,
    DialogBackdrop,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
  } from '@ui-sdk/svelte/dialog';
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  let {
    open = $bindable(false),
    title,
    description,
    size = 'md',
    trigger,
    triggerLabel,
    triggerVariant = 'primary',
    initialFocus,
    children,
    footer,
  }: {
    open?: boolean;
    title: string;
    description?: string;
    /** Dialog width, not a control size: `sm` = --width-form, `lg` = --width-reading. `md` is kept as an alias of `sm`. */
    size?: 'sm' | 'md' | 'lg';
    /** Custom trigger content. */
    trigger?: Snippet;
    triggerLabel?: string;
    triggerVariant?: 'primary' | 'secondary' | 'ghost';
    /** Where focus lands on open: a CSS selector (`'#name'`), an element or a function returning one; also 'content' | 'none'. Default: the first focusable element, which is the Close button, so forms should set this to their first field. */
    initialFocus?:
      string | HTMLElement | (() => HTMLElement | null | undefined) | 'content' | 'none' | 'auto';
    /** Body. */
    children?: Snippet;
    /** Footer actions, right-aligned. Use `<DialogClose>` or set `open = false`. */
    footer?: Snippet;
  } = $props();
</script>

<UiDialog bind:open>
  {#if trigger || triggerLabel}
    <DialogTrigger data-variant={triggerVariant} data-size="md">
      <span data-slot="button-content">
        {#if trigger}{@render trigger()}{:else}{triggerLabel}{/if}
      </span>
    </DialogTrigger>
  {/if}
  <DialogBackdrop />
  <DialogContent data-size={size === 'md' ? 'sm' : size} {initialFocus}>
    <header data-slot="dialog-header">
      <div>
        <DialogTitle>{title}</DialogTitle>
        {#if description}<DialogDescription>{description}</DialogDescription>{/if}
      </div>
      <DialogClose data-variant="ghost" data-size="sm" data-icon-only="" aria-label="Close">
        <Icon icon={Close} size="sm" />
      </DialogClose>
    </header>
    {#if children}<div data-slot="dialog-body">{@render children()}</div>{/if}
    {#if footer}<footer data-slot="dialog-footer">{@render footer()}</footer>{/if}
  </DialogContent>
</UiDialog>
