<!--
  One compact row in a Rows list: icon · name (and a small tag) · quiet meta · aside (when, status) · actions.
  One line, 36 px. The actions are icon Tools that show on hover and focus (always on touch); `menu` adds a ⋯
  More with the same entries as the row's right-click menu.
    <Row href={store.hrefOf(item)} name={item.name} meta="/projects/acme" aside="2 h ago"
         menu={itemMenu([item])} onAction={(v) => runItemAction(v, [item])}>
      {#snippet lead()}<ItemIcon {item} size={20} />{/snippet}
      {#snippet actions()}<Tool icon={Restore} label="Restore" size="sm" side="bottom" onclick={…} />{/snippet}
    </Row>
  `tone` colours the aside (warning: expires soon; danger: ended). `dim` quietens a row that no longer works.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { MenuEntry } from '#lib/components/index.ts';
  import { More } from '#lib/icons/index.ts';
  import { useRowsMenu } from './Rows.svelte';
  import Tool from './Tool.svelte';

  let {
    name,
    href,
    meta,
    mono = false,
    aside,
    tone,
    dim = false,
    title,
    lead,
    tag,
    actions,
    menu,
    onAction,
  }: {
    name: string;
    /** The row opens this (the name and icon are the link). */
    href?: string;
    /** Quiet text after the name: a path, an email, a note. */
    meta?: string;
    /** The meta is a path or an ID. */
    mono?: boolean;
    /** Right-aligned quiet text: when, a status. */
    aside?: string;
    tone?: 'warning' | 'danger' | 'success' | 'info';
    dim?: boolean;
    /** Full text for the aside (an exact date). */
    title?: string;
    lead?: Snippet;
    /** Right after the name: a small Badge ("You"). */
    tag?: Snippet;
    actions?: Snippet;
    menu?: MenuEntry[];
    onAction?: (value: string) => void;
  } = $props();

  const showMenu = useRowsMenu();
</script>

{#snippet main()}
  {#if lead}<span class="lead">{@render lead()}</span>{/if}
  <span class="name">{name}</span>
  {#if tag}<span class="tag">{@render tag()}</span>{/if}
  {#if meta}<span class="meta" data-mono={mono ? '' : undefined}>{meta}</span>{/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<li
  class="row"
  data-dim={dim ? '' : undefined}
  oncontextmenu={menu && onAction && showMenu ? (e) => showMenu(e, menu, onAction) : undefined}
>
  {#if href}<a class="main" {href}>{@render main()}</a>
  {:else}<span class="main">{@render main()}</span>{/if}
  {#if aside}<span class="aside" data-tone={tone} {title}>{aside}</span>{/if}
  {#if actions || menu}
    <span class="acts">
      {#if actions}{@render actions()}{/if}
      {#if menu && onAction}
        <Tool icon={More} label="More" {menu} {onAction} menuAlign="end" size="sm" side="bottom" />
      {/if}
    </span>
  {/if}
</li>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    height: var(--control-md);
    padding-inline: var(--space-2) var(--space-1);
    border-radius: var(--radius);
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .row:hover,
  .row:focus-within {
    background: var(--color-surface-hover);
  }
  .main {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    height: 100%;
    color: inherit;
    text-decoration: none;
    outline: none;
  }
  a.main:focus-visible .name {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .lead {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--icon-md);
  }
  .name {
    flex: 0 1 auto;
    min-width: 4ch;
    overflow: hidden;
    font: var(--type-label);
    color: var(--color-fg);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .tag {
    display: inline-flex;
    flex: none;
  }
  /* the meta gives way first */
  .meta {
    flex: 0 100 auto;
    min-width: 0;
    overflow: hidden;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .meta[data-mono] {
    font-family: var(--font-mono);
  }
  .aside {
    flex: none;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .aside[data-tone='warning'] {
    color: var(--color-warning);
  }
  .aside[data-tone='danger'] {
    color: var(--color-danger);
  }
  .aside[data-tone='success'] {
    color: var(--color-success);
  }
  .aside[data-tone='info'] {
    color: var(--color-info);
  }
  .acts {
    display: inline-flex;
    flex: none;
    gap: 2px; /* intrinsic: a tight cluster of row tools */
    opacity: 0;
    transition: opacity var(--duration-fast) var(--ease-standard);
  }
  .row:hover .acts,
  .row:focus-within .acts,
  .acts:has(:global([aria-expanded='true'])) {
    opacity: 1;
  }
  .row[data-dim] .main {
    opacity: 0.6;
  }
  @media (hover: none) and (pointer: coarse) {
    .acts {
      opacity: 1;
    }
  }
  @media (max-width: 640px) {
    .meta {
      display: none;
    }
  }
</style>
