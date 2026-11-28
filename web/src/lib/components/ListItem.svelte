<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    selected = false,
    disabled = false,
    href,
    onclick,
    leading,
    meta,
    children,
  }: {
    selected?: boolean;
    disabled?: boolean;
    /** Renders a link row. */
    href?: string;
    /** Renders a button row. */
    onclick?: (event: MouseEvent) => void;
    /** Leading slot: icon, file icon, avatar. */
    leading?: Snippet;
    /** Trailing meta (mono, muted): size, date, shortcut. */
    meta?: Snippet | string;
    children: Snippet;
  } = $props();
</script>

{#snippet row()}
  {#if leading}<span data-slot="list-item-leading">{@render leading()}</span>{/if}
  <span data-slot="list-item-label">{@render children()}</span>
  {#if meta}
    <span data-slot="list-item-meta"
      >{#if typeof meta === 'string'}{meta}{:else}{@render meta()}{/if}</span
    >
  {/if}
{/snippet}

<li>
  {#if href}
    <a
      {href}
      data-slot="list-item"
      data-selected={selected ? '' : undefined}
      aria-current={selected ? 'page' : undefined}
      aria-disabled={disabled ? 'true' : undefined}>{@render row()}</a
    >
  {:else if onclick}
    <button
      type="button"
      data-slot="list-item"
      data-selected={selected ? '' : undefined}
      aria-pressed={selected}
      {disabled}
      {onclick}>{@render row()}</button
    >
  {:else}
    <div data-slot="list-item" data-selected={selected ? '' : undefined} data-static>
      {@render row()}
    </div>
  {/if}
</li>
