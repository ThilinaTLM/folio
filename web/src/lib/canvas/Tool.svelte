<!--
  The canvas control: an icon-only button with a rich tooltip (name, shortcut, one line of help).
  Text lives in the tooltip, not on the button. Variants:
    <Tool icon={Upload} label="Upload" hint="Add files to this folder" shortcut="u" onclick={…} />
    <Tool icon={Ellipsis} label="More" menu={entries} onAction={run} />      opens a menu
    <Tool label="acme" href="/canvas/projects/acme">{#snippet glyph()}<ItemIcon … />{/snippet}</Tool>
  `tone="accent"` is the one primary action on screen; `pressed` marks toggles; `badge` is a small count.
-->
<script lang="ts">
  import { Menu, MenuContent, MenuTrigger } from '@ui-sdk/svelte/menu';
  import { Tooltip, TooltipContent, TooltipShortcut, TooltipTrigger } from '@ui-sdk/svelte/tooltip';
  import type { Snippet } from 'svelte';
  import { Icon, MenuEntries, type IconGlyph, type MenuEntry } from '#lib/components/index.ts';

  let {
    icon,
    glyph,
    label,
    hint,
    shortcut,
    side = 'top',
    tone,
    pressed,
    badge,
    disabled = false,
    href,
    onclick,
    menu,
    onAction,
    menuAlign = 'center',
    size = 'md',
  }: {
    icon?: IconGlyph;
    /** Custom glyph instead of `icon` (file and folder icons). */
    glyph?: Snippet;
    label: string;
    hint?: string;
    shortcut?: string;
    side?: 'top' | 'bottom' | 'left' | 'right';
    tone?: 'accent' | 'danger';
    pressed?: boolean;
    /** A count, or `true` for a dot (something new). */
    badge?: number | boolean;
    disabled?: boolean;
    href?: string;
    onclick?: (e: MouseEvent) => void;
    menu?: MenuEntry[];
    onAction?: (value: string) => void;
    menuAlign?: 'start' | 'center' | 'end';
    /** md: islands (36; 18 px line icons, 20 px filled glyphs); sm: window headers and dense rows (28, 16 px).
     *  canvas.css sizes the glyph, so a `glyph` snippet's own size prop doesn't matter. */
    size?: 'sm' | 'md';
  } = $props();

  const attrs = $derived({
    class: 'tool',
    'data-tone': tone,
    'data-size': size,
    'aria-label': label,
    'aria-pressed': pressed,
    'data-pressed': pressed ? '' : undefined,
  });
</script>

{#snippet face()}
  {#if glyph}{@render glyph()}{:else if icon}<Icon {icon} {size} />{/if}
  {#if badge === true}<span class="badge" data-dot></span>{:else if badge}<span class="badge"
      >{badge}</span
    >{/if}
{/snippet}

<Tooltip delay={250} {shortcut}>
  <TooltipTrigger>
    {#snippet render({ props })}
      {#if menu}
        <Menu {onAction}>
          <MenuTrigger {...props} {...attrs} {disabled}>{@render face()}</MenuTrigger>
          <MenuContent align={menuAlign} {side} sideOffset={10}
            ><MenuEntries items={menu} /></MenuContent
          >
        </Menu>
      {:else if href}
        <a {...props} {...attrs} {href}>{@render face()}</a>
      {:else}
        <!-- aria-disabled, not disabled: a disabled button can't show its tooltip, and the tooltip says why -->
        <button
          type="button"
          {...props}
          {...attrs}
          aria-disabled={disabled || undefined}
          onclick={(e) => !disabled && onclick?.(e)}>{@render face()}</button
        >
      {/if}
    {/snippet}
  </TooltipTrigger>
  <TooltipContent {side} sideOffset={10} collisionPadding={12} data-rich="">
    <span class="tip-head"
      ><span class="tip-title">{label}</span>{#if shortcut}<TooltipShortcut />{/if}</span
    >
    {#if hint}<span class="tip-hint">{hint}</span>{/if}
  </TooltipContent>
</Tooltip>
