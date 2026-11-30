<!--
  A list of compact rows (Row), for the pages that list things: Recent, Trash, Shared links, Admin. Not a table:
  no column headers, one line per thing, the meta in the row's quiet text. An optional section header: a small
  title, a count or note, and the section's own tools on the right.
    <Rows title="Today" label="Changed today">
      {#each items as item (item.id)}<Row name={item.name} … />{/each}
    </Rows>
  Rows also owns the right-click menu of its rows (a Row's `menu`).
-->
<script module lang="ts">
  import { getContext, setContext } from 'svelte';
  import type { MenuEntry } from '#lib/components/index.ts';
  type Show = (e: MouseEvent, entries: MenuEntry[], onAction: (v: string) => void) => void;
  const KEY = Symbol('folio-rows');
  export const useRowsMenu = () => getContext<Show | undefined>(KEY);
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import ContextMenu from '#lib/app/ContextMenu.svelte';

  let {
    label,
    title,
    note,
    tools,
    children,
  }: {
    /** The list's accessible name (defaults to the title). */
    label?: string;
    /** A small section title ("Today", "Users"). */
    title?: string;
    /** Quiet text after the title: a count, one line of context. */
    note?: string;
    /** The section's own tools, right of the title (Tool size="sm"). */
    tools?: Snippet;
    children?: Snippet;
  } = $props();

  let ctx: ContextMenu;
  setContext<Show>(KEY, (e, entries, onAction) => ctx.show(e, entries, onAction));
</script>

<section class="rows">
  {#if title || note || tools}
    <header class="rows-head">
      {#if title}<h2>{title}</h2>{/if}
      {#if note}<span class="note">{note}</span>{/if}
      {#if tools}<span class="tools">{@render tools()}</span>{/if}
    </header>
  {/if}
  {#if children}<ul role="list" aria-label={label ?? title}>{@render children()}</ul>{/if}
</section>
<ContextMenu bind:this={ctx} />

<style>
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .rows-head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-sm);
    padding-inline: var(--space-2);
  }
  h2 {
    margin: 0;
    font: var(--type-caption);
    font-weight: 500;
    color: var(--color-fg-muted);
  }
  .note {
    overflow: hidden;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .tools {
    display: inline-flex;
    gap: var(--space-1);
    margin-inline-start: auto;
  }
  ul {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
