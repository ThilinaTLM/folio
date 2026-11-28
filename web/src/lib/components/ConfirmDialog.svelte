<script lang="ts">
  import {
    AlertDialog,
    AlertDialogBackdrop,
    AlertDialogClose,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogTitle,
    AlertDialogTrigger,
  } from '@ui-sdk/svelte/alert-dialog';
  import type { Snippet } from 'svelte';

  let {
    open = $bindable(false),
    title,
    description,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    /** `danger` renders the solid danger button: the one place it is allowed. */
    tone = 'default',
    onconfirm,
    trigger,
    triggerLabel,
    triggerVariant = 'danger',
  }: {
    open?: boolean;
    title: string;
    description?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: 'default' | 'danger';
    /** May return a Promise: the confirm button shows a spinner until it settles. */
    onconfirm?: () => void | Promise<unknown>;
    trigger?: Snippet;
    triggerLabel?: string;
    triggerVariant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  } = $props();
</script>

<AlertDialog bind:open>
  {#if trigger || triggerLabel}
    <AlertDialogTrigger data-variant={triggerVariant} data-size="md">
      <span data-slot="button-content">
        {#if trigger}{@render trigger()}{:else}{triggerLabel}{/if}
      </span>
    </AlertDialogTrigger>
  {/if}
  <AlertDialogBackdrop />
  <AlertDialogContent data-size="sm">
    <header data-slot="dialog-header">
      <div>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        {#if description}<AlertDialogDescription>{description}</AlertDialogDescription>{/if}
      </div>
    </header>
    <footer data-slot="dialog-footer">
      <AlertDialogClose data-variant="secondary" data-size="md">{cancelLabel}</AlertDialogClose>
      <AlertDialogClose
        value="confirm"
        action={onconfirm}
        data-variant={tone === 'danger' ? 'danger-solid' : 'primary'}
        data-size="md"
      >
        {confirmLabel}
      </AlertDialogClose>
    </footer>
  </AlertDialogContent>
</AlertDialog>
