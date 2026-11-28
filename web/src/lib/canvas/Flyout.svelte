<!--
  An anchored card: the canvas replacement for centred dialogs. It opens beside the thing you acted on and
  grows from it (a small scale/fade, off with reduced motion). Esc and a click outside close it; focus moves in
  and returns to where it was. Same surface as a pod. On phones (< 760px) it becomes a bottom sheet.

    <Flyout bind:open anchor={buttonEl} title="Share" side="bottom" align="end">
      …content…
      {#snippet footer()}<Button>Done</Button>{/snippet}
    </Flyout>

  `anchor` is an element, a point `{ x, y }`, or nothing (top centre, under the prompt).
  Open one from code with `ui.shareItem(item, anchor)`, `ui.moveItems(items, copy, anchor)`, or `anchorFor(…)`.
-->
<script module lang="ts">
  export type FlyoutAnchor = Element | { x: number; y: number } | null | undefined;
  /** Focus starts on the first control of the body (not on the close button in the title row). */
  const FIRST_FIELD =
    '[data-slot="flyout-body"] :is(input, button, textarea, [tabindex]):not([disabled], [tabindex="-1"])';
</script>

<script lang="ts">
  import { Close } from '#lib/icons/index.ts';
  import {
    Popover,
    PopoverClose,
    PopoverContent,
    PopoverTitle,
    type PopoverContentProps,
  } from '@ui-sdk/svelte/popover';
  import type { Snippet } from 'svelte';
  import { Icon } from '#lib/components/index.ts';

  let {
    open = $bindable(false),
    anchor,
    side = 'bottom',
    align = 'start',
    title,
    label,
    size = 'md',
    initialFocus = FIRST_FIELD,
    head,
    children,
    footer,
    onclose,
  }: {
    open?: boolean;
    anchor?: FlyoutAnchor;
    side?: 'top' | 'bottom' | 'left' | 'right';
    align?: 'start' | 'center' | 'end';
    /** Small heading with a close button. Without it the card is just its content (confirmations). */
    title?: string;
    /** Accessible name when there is no visible title. */
    label?: string;
    /** sm: a confirmation (auto width); md: a form (20rem); lg: a picker or list (24rem). */
    size?: 'sm' | 'md' | 'lg';
    initialFocus?: PopoverContentProps['initialFocus'];
    /** Extra content in the title row (a subtitle or a tool). */
    head?: Snippet;
    children: Snippet;
    footer?: Snippet;
    /** After it closed for any reason. */
    onclose?: () => void;
  } = $props();

  /** Without an anchor it opens top centre, under the prompt. */
  const fallback = $derived({ x: (globalThis.innerWidth ?? 800) / 2, y: 64 });
  const at = $derived(anchor ?? fallback);
  const narrow = () => typeof matchMedia === 'function' && matchMedia('(max-width: 759px)').matches;
  let presentation = $state<'popover' | 'sheet'>('popover');
  $effect(() => {
    if (open) presentation = narrow() ? 'sheet' : 'popover';
  });
</script>

<Popover
  bind:open
  {presentation}
  onOpenChange={(next) => {
    if (!next) onclose?.();
  }}
>
  <PopoverContent
    anchor={at}
    side={anchor ? side : 'bottom'}
    align={anchor ? align : 'center'}
    sideOffset={10}
    collisionPadding={12}
    {initialFocus}
    aria-label={title ? undefined : label}
    data-flyout=""
    data-size={size}
  >
    {#if title}
      <div data-slot="flyout-head">
        <PopoverTitle>{title}</PopoverTitle>
        {@render head?.()}
        <PopoverClose data-variant="ghost" data-size="sm" data-icon-only="" aria-label="Close">
          <Icon icon={Close} size="sm" />
        </PopoverClose>
      </div>
    {/if}
    <div data-slot="flyout-body">{@render children()}</div>
    {#if footer}<div data-slot="flyout-foot">{@render footer()}</div>{/if}
  </PopoverContent>
</Popover>
