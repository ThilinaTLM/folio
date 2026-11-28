<!--
  Confirm in place: a tiny flyout at the control that was pressed: one line of consequence, a quiet cancel and a
  danger-tinted confirm. Only for what can't be undone (reversible things get an Undo toast instead).
  One per screen; set the request from the click:

    let ask = $state<ConfirmRequest | null>(null);
    <Tool … onclick={(e) => (ask = { anchor: e.currentTarget, message: 'Delete forever?', confirmLabel: 'Delete', run: del })} />
    <Confirm bind:request={ask} />

  Focus starts on Cancel; Esc or a click elsewhere cancels. Without an anchor it opens top centre.
-->
<script module lang="ts">
  import type { FlyoutAnchor } from './Flyout.svelte';
  export interface ConfirmRequest {
    anchor?: FlyoutAnchor;
    /** What will happen, in one line. */
    message: string;
    confirmLabel?: string;
    side?: 'top' | 'bottom' | 'left' | 'right';
    align?: 'start' | 'center' | 'end';
    run: () => void | Promise<unknown>;
  }
</script>

<script lang="ts">
  import { PopoverClose } from '@ui-sdk/svelte/popover';
  import { Button } from '#lib/components/index.ts';
  import Flyout from './Flyout.svelte';

  let { request = $bindable(null) }: { request: ConfirmRequest | null } = $props();

  // The card keeps its text while it fades out.
  let shown = $state<ConfirmRequest | null>(null);
  $effect(() => {
    if (request) shown = request;
  });
</script>

<Flyout
  bind:open={
    () => !!request,
    (v) => {
      if (!v) request = null;
    }
  }
  anchor={shown?.anchor}
  side={shown?.side ?? 'bottom'}
  align={shown?.align ?? 'center'}
  size="sm"
  label="Confirm"
  initialFocus="[data-cancel]"
>
  <p class="msg">{shown?.message}</p>
  <div class="row">
    <PopoverClose data-cancel="" data-variant="ghost" data-size="sm">Cancel</PopoverClose>
    <Button
      variant="danger"
      size="sm"
      onclick={() => {
        const run = request?.run;
        request = null;
        return run?.();
      }}>{shown?.confirmLabel ?? 'Confirm'}</Button
    >
  </div>
</Flyout>

<style>
  .msg {
    max-width: 18rem;
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg);
  }
  .row {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-1);
  }
</style>
