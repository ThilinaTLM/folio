<!--
  One row per response. The first column (submitted time + form version) is sticky, the header shows the
  question labels, and each cell shows the answer. Click a row (or Enter) to open the detail drawer.
-->
<script lang="ts">
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Badge, IconButton, Table } from '#lib/components/index.ts';
  import { formatDateTime, relativeTime } from '#lib/app/format.ts';
  import type { FormResponse } from '#lib/mock/index.ts';
  import { columnsFor } from './responses.ts';
  import { answerText, type FormDef } from './schema.ts';

  let {
    def,
    responses,
    allResponses,
    currentVersion,
    onopen,
    ondelete,
  }: {
    def: FormDef;
    /** Filtered rows to show. */
    responses: FormResponse[];
    /** Unfiltered, so columns stay stable while filtering. */
    allResponses: FormResponse[];
    currentVersion: number;
    onopen: (r: FormResponse) => void;
    ondelete: (r: FormResponse) => void;
  } = $props();

  const columns = $derived(columnsFor(def, allResponses));

  function key(e: KeyboardEvent, r: FormResponse) {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onopen(r);
    }
  }
</script>

<Table aria-label="Responses table" maxHeight="70dvh">
    <thead>
      <tr>
        <th scope="col" class="first">Submitted</th>
        {#each columns as c (c.id)}
          <th scope="col" title={c.question ? c.label : `${c.label} (removed from the form)`} data-removed={c.question ? undefined : ''}>{c.label}</th>
        {/each}
        <th scope="col" class="last"><span class="visually-hidden">Actions</span></th>
      </tr>
    </thead>
    <tbody>
      {#each responses as r (r.id)}
        <tr tabindex="0" data-interactive aria-label="Response from {formatDateTime(r.submittedAt)}" onclick={() => onopen(r)} onkeydown={(e) => key(e, r)}>
          <th scope="row" class="first">
            <span class="when" title={formatDateTime(r.submittedAt)}>{relativeTime(r.submittedAt)}</span>
            <Badge title="Submitted against version {r.formVersion}">v{r.formVersion}</Badge>
          </th>
          {#each columns as c (c.id)}
            {@const text = answerText(c.question, r.answers[c.id])}
            <td title={text}>{#if text}{text}{:else}<span class="blank">–</span>{/if}</td>
          {/each}
          <td class="last">
            <IconButton
              icon={Trash2}
              label="Delete response"
              size="sm"
              onclick={(e) => {
                e.stopPropagation();
                ondelete(r);
              }}
            />
          </td>
        </tr>
      {/each}
    </tbody>
</Table>

<style>
  th,
  td {
    /* long answers truncate; the full text is in the title and the drawer */
    max-width: var(--width-panel);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  thead th[data-removed] {
    font-style: italic;
  }
  .first {
    position: sticky;
    inset-inline-start: 0;
    background: var(--color-surface);
    border-inline-end: 1px solid var(--color-border);
    color: var(--color-fg);
    font-weight: inherit; /* row header: not the strong table-header weight */
  }
  thead .first {
    z-index: calc(var(--z-sticky) + 1);
    background: var(--color-bg-subtle);
    font-weight: var(--weight-strong);
    color: var(--color-fg-muted);
  }
  tbody .first {
    z-index: var(--z-sticky);
    display: table-cell;
  }
  .when {
    margin-inline-end: var(--space-2);
  }
  td:not(.last) {
    color: var(--color-fg-muted);
  }
  .blank {
    color: var(--color-fg-subtle);
  }
  .last {
    width: var(--control-md);
    padding-inline: var(--space-1);
    text-align: end;
  }
  tbody tr:hover :is(td, th) {
    background: var(--color-surface-hover);
  }
  tbody tr:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: -2px;
  }
</style>
