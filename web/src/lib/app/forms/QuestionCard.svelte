<!-- One question in the builder: label, type, help, required, options / scale settings, id, and actions. -->
<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import GripVertical from '@lucide/svelte/icons/grip-vertical';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Card, Icon, IconButton, Select, Switch, TextField } from '#lib/components/index.ts';
  import OptionsEditor from './OptionsEditor.svelte';
  import {
    DEFAULT_SCALE,
    QUESTION_TYPES,
    TYPE_LABEL,
    canAllowOther,
    hasOptions,
    type FormIssue,
    type FormQuestion,
    type QuestionType,
  } from './schema.ts';

  let {
    q = $bindable(),
    index,
    issues = [],
    handleProps = {},
    onlabel,
    onduplicate,
    ondelete,
  }: {
    q: FormQuestion;
    index: number;
    issues?: FormIssue[];
    /** Props for the drag handle (from `Sortable.handle`). */
    handleProps?: Record<string, unknown>;
    /** Label edited: the builder keeps fresh ids in step with it. */
    onlabel: (label: string) => void;
    onduplicate: () => void;
    ondelete: () => void;
  } = $props();

  const typeOptions = QUESTION_TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] }));

  function setType(next: string | null) {
    if (!next || next === q.type) return;
    const t = next as QuestionType;
    q.type = t;
    if (hasOptions(t)) q.options ??= [{ id: 'Option 1', label: 'Option 1' }, { id: 'Option 2', label: 'Option 2' }];
    else delete q.options;
    if (!canAllowOther(t)) delete q.allow_other;
    if (t === 'scale') {
      q.min ??= DEFAULT_SCALE.min;
      q.max ??= DEFAULT_SCALE.max;
    } else {
      delete q.min, delete q.max, delete q.min_label, delete q.max_label;
    }
  }

  const labelError = $derived(issues.find((i) => i.path.endsWith('.label'))?.message);
  const otherIssues = $derived(issues.filter((i) => !i.path.endsWith('.label') && !i.path.includes('.options.')));
</script>

<Card>
<div class="card">
  <div class="top">
    <button type="button" class="grip" aria-label="Reorder question {index + 1}: drag, or use the arrow keys" {...handleProps}>
      <Icon icon={GripVertical} size="md" />
    </button>
    <span class="num">{index + 1}</span>
    <div class="label">
      <TextField aria-label="Question {index + 1} label" error={labelError} bind:value={() => q.label, (v) => ((q.label = v), onlabel(v))} />
    </div>
    <div class="type">
      <Select aria-label="Question type" options={typeOptions} bind:value={() => q.type, setType} />
    </div>
  </div>

  <div class="body">
    <TextField
      size="sm"
      aria-label="Help text (Markdown, optional)"
      placeholder="Help text (Markdown, optional)"
      bind:value={() => q.help ?? '', (v) => (q.help = v || undefined)}
    />

    {#if q.options}
      <OptionsEditor bind:options={q.options} group={q.id} otherShown={q.allow_other} />
      {#if canAllowOther(q.type)}
        <Switch bind:checked={() => !!q.allow_other, (v) => (q.allow_other = v || undefined)}>Let people answer “Other”</Switch>
      {/if}
    {:else if q.type === 'scale'}
      <div class="scale">
        <TextField size="sm" type="number" label="From" bind:value={() => String(q.min ?? DEFAULT_SCALE.min), (v) => (q.min = v === '' ? undefined : Number(v))} />
        <TextField size="sm" type="number" label="To" bind:value={() => String(q.max ?? DEFAULT_SCALE.max), (v) => (q.max = v === '' ? undefined : Number(v))} />
        <TextField size="sm" label="Low label" placeholder="Not at all" bind:value={() => q.min_label ?? '', (v) => (q.min_label = v || undefined)} />
        <TextField size="sm" label="High label" placeholder="Absolutely" bind:value={() => q.max_label ?? '', (v) => (q.max_label = v || undefined)} />
      </div>
    {/if}

    {#each otherIssues as issue}
      <p class="issue">{issue.message}</p>
    {/each}
  </div>

  <div class="foot">
    <code class="id" title="Stable id: the key of this question in every response">id: {q.id}</code>
    <span class="spacer"></span>
    <Switch bind:checked={() => !!q.required, (v) => (q.required = v || undefined)}>Required</Switch>
    <IconButton icon={Copy} label="Duplicate question" size="sm" onclick={onduplicate} />
    <IconButton icon={Trash2} label="Delete question" size="sm" onclick={ondelete} />
  </div>
</div>
</Card>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .top {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
  }
  .grip {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--control-md);
    height: var(--control-md);
    padding: 0;
    background: none;
    border: 0;
    border-radius: var(--radius-md);
    color: var(--color-fg-subtle);
    cursor: grab;
    touch-action: none;
  }
  .grip:hover {
    background: var(--color-surface-hover);
    color: var(--color-fg);
  }
  .grip:focus-visible {
    outline: 2px solid var(--color-focus);
  }
  .num {
    flex: none;
    min-width: var(--icon-md);
    font: var(--type-label);
    line-height: var(--control-md);
    color: var(--color-fg-subtle);
    font-variant-numeric: tabular-nums;
  }
  .label {
    flex: 1;
    min-width: 0;
  }
  .type {
    /* Layout width: wide enough for "Multiple choice" with the caret. */
    flex: 0 0 var(--width-tile);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    /* Aligns with the label: grip + number + gaps. */
    padding-inline-start: calc(var(--control-md) + var(--icon-md) + var(--space-4));
  }
  .scale {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2) var(--space-3);
  }
  .issue {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-danger);
  }
  .foot {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding-inline-start: calc(var(--control-md) + var(--icon-md) + var(--space-4));
  }
  .spacer {
    flex: 1;
  }
  .id {
    font: var(--type-code);
    color: var(--color-fg-subtle);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 40rem) {
    .top {
      flex-wrap: wrap;
    }
    .type {
      flex-basis: 100%;
    }
    .body,
    .foot {
      padding-inline-start: 0;
    }
  }
</style>
