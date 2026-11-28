<!-- Options of a choice question: one row per option, drag (or ArrowUp/Down on the handle) to reorder, Enter adds the next. -->
<script lang="ts">
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { tick } from 'svelte';
  import { Button, Icon, IconButton, TextField } from '#lib/components/index.ts';
  import type { FormOption } from './schema.ts';
  import { Sortable, moveItem } from './sortable.svelte.ts';

  let { options = $bindable(), group, otherShown = false }: { options: FormOption[]; group: string; otherShown?: boolean } = $props();

  // svelte-ignore state_referenced_locally
  const sort = new Sortable(`opt-${group}`, (from, to) => moveItem(options, from, to));
  let list: HTMLElement | undefined = $state();

  /** The id follows the label until the author sets a different id in YAML ({id, label}). */
  function setLabel(o: FormOption, label: string) {
    if (o.id === o.label) o.id = label;
    o.label = label;
  }

  async function add(after = options.length - 1) {
    let n = options.length + 1;
    while (options.some((o) => o.id === `Option ${n}`)) n++;
    options.splice(after + 1, 0, { id: `Option ${n}`, label: `Option ${n}` });
    await tick();
    const input = list?.querySelectorAll<HTMLInputElement>('input')[after + 1];
    input?.focus();
    input?.select();
  }

  const dupe = (o: FormOption) => options.filter((x) => x.id === o.id).length > 1;
</script>

<div class="options" bind:this={list}>
  {#each options as o, i (i)}
    <div class="row" {...sort.row(i)}>
      <button type="button" class="grip" aria-label="Reorder option {i + 1}: drag, or use the arrow keys" {...sort.handle(i, options.length)}>
        <Icon icon={GripVertical} size="sm" />
      </button>
      <div
        class="input"
        role="presentation"
        onkeydown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add(i);
          }
        }}
      >
        <TextField
          size="sm"
          aria-label="Option {i + 1}"
          error={dupe(o) ? 'Duplicate option' : undefined}
          bind:value={() => o.label, (v) => setLabel(o, v)}
        />
      </div>
      <IconButton icon={X} label="Remove option {i + 1}" size="sm" disabled={options.length <= 1} onclick={() => void options.splice(i, 1)} />
    </div>
  {/each}
  {#if otherShown}
    <div class="row other">
      <span class="grip" aria-hidden="true"></span>
      <span class="other-text">Other (people type their own answer)</span>
    </div>
  {/if}
  <div class="add"><Button size="sm" variant="ghost" icon={Plus} onclick={() => add()}>Add option</Button></div>
</div>

<style>
  .options {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    border-radius: var(--radius-md);
    position: relative;
  }
  .row[data-sort-dragging] {
    opacity: 0.5;
  }
  /* Insertion line where the dragged row will land. */
  .row[data-sort-over]::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    height: 2px; /* focus-ring weight */
    background: var(--color-accent);
    border-radius: var(--radius-full);
  }
  .row[data-sort-over='before']::after {
    top: calc(var(--space-1) / -2 - 1px);
  }
  .row[data-sort-over='after']::after {
    bottom: calc(var(--space-1) / -2 - 1px);
  }
  .input {
    flex: 1;
    min-width: 0;
  }
  .grip {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--control-sm);
    height: var(--control-sm);
    padding: 0;
    background: none;
    border: 0;
    border-radius: var(--radius-sm);
    color: var(--color-fg-subtle);
    cursor: grab;
    touch-action: none;
  }
  button.grip:hover {
    background: var(--color-surface-hover);
    color: var(--color-fg);
  }
  button.grip:focus-visible {
    outline: 2px solid var(--color-focus);
  }
  .other {
    align-items: center;
    min-height: var(--control-sm);
  }
  .other-text {
    font: var(--type-ui);
    color: var(--color-fg-subtle);
  }
  .add {
    padding-inline-start: calc(var(--control-sm) + var(--space-2));
  }
</style>
