<!--
  Owner's responses screen for a form: a summary tab (per-question charts) and a table tab (one row per
  response, detail drawer), date filters, client-side CSV / JSON / JSONL export, delete with confirm, and
  the CLI equivalents in a "For agents" popover.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import Bot from '@lucide/svelte/icons/bot';
  import ChartColumn from '@lucide/svelte/icons/chart-column';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronUp from '@lucide/svelte/icons/chevron-up';
  import Download from '@lucide/svelte/icons/download';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Send from '@lucide/svelte/icons/send';
  import Table2 from '@lucide/svelte/icons/table-2';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { toast } from '@ui-sdk/svelte/toast';
  import { onMount } from 'svelte';
  import { defineShortcut } from '#lib/app/shortcuts.ts';
  import { formatDateTime, plural, relativeTime } from '#lib/app/format.ts';
  import { Badge, Banner, Breadcrumbs, Button, ConfirmDialog, Drawer, EmptyState, FileIcon, Icon, IconButton, Popover, Select, Tabs, TextField } from '#lib/components/index.ts';
  import Menu from '#lib/components/Menu.svelte';
  import { store, type FileItem, type FormResponse } from '#lib/mock/index.ts';
  import CliCommand from './CliCommand.svelte';
  import ResponseSummary from './ResponseSummary.svelte';
  import ResponseTable from './ResponseTable.svelte';
  import { columnsFor, downloadExport, type Format } from './responses.ts';
  import { answerText, parseForm } from './schema.ts';

  let { file }: { file: FileItem } = $props();

  const parsed = $derived(parseForm(store.content(file.id) ?? ''));
  const def = $derived(parsed.def);
  const all = $derived([...store.responsesOf(file.id)].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));

  // ---- filters -------------------------------------------------------------------------------
  let range = $state<string | null>('all');
  let from = $state('');
  let to = $state('');
  let version = $state<string | null>('all');

  const DAY = 864e5;
  const since = $derived.by(() => {
    if (range === 'custom') return from ? new Date(`${from}T00:00:00`).getTime() : 0;
    const days = { '24h': 1, '7d': 7, '30d': 30 }[range ?? ''];
    return days ? Date.now() - days * DAY : 0;
  });
  const until = $derived(range === 'custom' && to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity);
  const rows = $derived(
    all.filter((r) => {
      const t = Date.parse(r.submittedAt);
      return t >= since && t <= until && (version === 'all' || String(r.formVersion) === version);
    }),
  );
  const filtered = $derived(rows.length !== all.length);
  const versions = $derived([...new Set(all.map((r) => r.formVersion))].sort((a, b) => b - a));
  const staleCount = $derived(all.filter((r) => r.formVersion !== file.version).length);

  function clearFilters() {
    range = 'all';
    from = to = '';
    version = 'all';
  }

  // ---- ui state ------------------------------------------------------------------------------
  let tab = $state<string | null>('summary');
  let openId = $state<string | null>(null);
  let drawerOpen = $state(false);
  let confirmOpen = $state(false);
  let target = $state<FormResponse | null>(null);

  const openRow = $derived(rows.find((r) => r.id === openId) ?? all.find((r) => r.id === openId));
  const openIndex = $derived(rows.findIndex((r) => r.id === openId));

  function show(r: FormResponse) {
    openId = r.id;
    drawerOpen = true;
  }
  function step(d: number) {
    const next = rows[openIndex + d];
    if (next) openId = next.id;
  }
  function askDelete(r: FormResponse) {
    target = r;
    confirmOpen = true;
  }
  function doDelete() {
    if (!target) return;
    const wasOpen = target.id === openId;
    store.deleteResponse(target.id);
    if (wasOpen) drawerOpen = false;
    toast('Response deleted');
  }

  function exportAs(format: string) {
    if (!def) return;
    downloadExport(format as Format, def, rows, file.name.replace(/\.form\.yaml$/, ''));
    toast(`Exported ${plural(rows.length, 'response')} as ${format.toUpperCase()}`);
  }

  const path = $derived(store.pathOf(file));
  const sinceArg = $derived(since ? new Date(since).toISOString().slice(0, 10) : new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10));
  const cliSince = $derived(range === 'custom' || since ? `--since ${sinceArg}` : '--since 2026-11-21');

  onMount(() => {
    const offs = [
      defineShortcut({ keys: 'e', description: 'Open the form builder', group: 'Form', run: () => goto(`/forms/${file.id}/edit`) }),
      defineShortcut({ keys: ['j', 'arrowdown'], description: 'Next response', group: 'Form', when: () => drawerOpen, run: () => step(1), display: ['J'] }),
      defineShortcut({ keys: ['k', 'arrowup'], description: 'Previous response', group: 'Form', when: () => drawerOpen, run: () => step(-1), display: ['K'] }),
    ];
    return () => offs.forEach((off) => off());
  });

  const crumbs = $derived([
    ...store.ancestors(file).map((f) => ({ label: f.id === store.rootId ? 'My files' : f.name, href: store.hrefOf(f) })),
    { label: file.name, href: store.hrefOf(file) },
    { label: 'Responses' },
  ]);
  const tabs = $derived([
    { value: 'summary', label: 'Summary', icon: ChartColumn },
    { value: 'table', label: 'Table', icon: Table2, count: rows.length },
  ]);
  const rangeOptions = [
    { value: 'all', label: 'All time' },
    { value: '24h', label: 'Last 24 hours' },
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
    { value: 'custom', label: 'Custom range…' },
  ];
  const exportItems = $derived([
    { value: 'csv', label: 'CSV', icon: Download },
    { value: 'json', label: 'JSON', icon: Download },
    { value: 'jsonl', label: 'JSONL', icon: Download },
  ]);
  const detailCols = $derived(def ? columnsFor(def, openRow ? [openRow] : []) : []);
</script>

<svelte:head><title>Responses · {file.name} · folio</title></svelte:head>

<div class="page">
  <Breadcrumbs items={crumbs} />
  <header class="head">
    <FileIcon kind="form" name={file.name} size={40} />
    <div class="title">
      <h1>{def?.title ?? file.name}</h1>
      <div class="meta">
        <Badge tone="accent" count>{all.length}</Badge>
        <span>{all.length === 1 ? 'response' : 'responses'}</span>
        <Badge tone={file.state === 'closed' ? 'neutral' : 'success'} dot>{file.state === 'closed' ? 'Closed' : 'Open'}</Badge>
        <Badge>v{file.version}</Badge>
        {#if all[0]}<span>Last one {relativeTime(all[0].submittedAt)}</span>{/if}
      </div>
    </div>
    <div class="actions">
      <Popover variant="ghost" title="For agents" description="The same data from the terminal." align="end">
        {#snippet trigger()}<Icon icon={Bot} size="sm" />For agents{/snippet}
        <div class="cli-stack">
          <CliCommand label="All responses as CSV" command="folio form responses {path} --format csv" />
          <CliCommand label="One JSON object per line, since a date" command="folio form responses {path} --format jsonl {cliSince}" />
          <CliCommand label="Stop accepting responses" command="folio form close {path}" />
        </div>
      </Popover>
      <Button variant="ghost" icon={Pencil} href="/forms/{file.id}/edit">Edit form</Button>
      <Button variant="ghost" icon={Send} href="/forms/{file.id}/fill">Open fill-in page</Button>
      <Menu label="Export" icon={Download} items={exportItems} onAction={exportAs} />
    </div>
  </header>

  {#if !def}
    <Banner tone="danger" title="This form's YAML is invalid">
      {parsed.issues[0]?.message}
      {#snippet action()}<Button size="sm" href="/forms/{file.id}/edit">Fix in builder</Button>{/snippet}
    </Banner>
  {:else if !all.length}
    <EmptyState title="No responses yet" description="Share the form with a link and answers will show up here.">
      {#snippet actions()}<Button variant="primary" icon={Send} href="/forms/{file.id}/fill">Open fill-in page</Button>{/snippet}
    </EmptyState>
  {:else}
    {#if staleCount}
      <Banner tone="info">
        {plural(staleCount, 'response')} came in on an older version of the form. Columns for questions that were removed are shown in italics.
      </Banner>
    {/if}

    <div class="bar">
      <Tabs aria-label="Responses view" items={tabs} bind:value={tab} />
      <div class="filters">
        <div class="f-range"><Select size="sm" aria-label="Date range" options={rangeOptions} bind:value={range} /></div>
        {#if range === 'custom'}
          <div class="f-date"><TextField size="sm" type="date" aria-label="From date" bind:value={from} /></div>
          <span class="to">to</span>
          <div class="f-date"><TextField size="sm" type="date" aria-label="To date" bind:value={to} /></div>
        {/if}
        {#if versions.length > 1}
          <div class="f-range">
            <Select
              size="sm"
              aria-label="Form version"
              options={[{ value: 'all', label: 'All versions' }, ...versions.map((v) => ({ value: String(v), label: `Version ${v}${v === file.version ? ' (current)' : ''}` }))]}
              bind:value={version}
            />
          </div>
        {/if}
        {#if filtered}
          <span class="count">{rows.length} of {all.length}</span>
          <Button size="sm" variant="ghost" onclick={clearFilters}>Clear</Button>
        {/if}
      </div>
    </div>

    {#if !rows.length}
      <EmptyState title="No responses match" description="Try a wider date range or another version.">
        {#snippet actions()}<Button onclick={clearFilters}>Clear filters</Button>{/snippet}
      </EmptyState>
    {:else if tab === 'summary'}
      <ResponseSummary {def} responses={rows} />
    {:else}
      <ResponseTable {def} responses={rows} allResponses={all} currentVersion={file.version} onopen={show} ondelete={askDelete} />
    {/if}
  {/if}
</div>

<Drawer bind:open={drawerOpen} title="Response" description={openRow ? formatDateTime(openRow.submittedAt) : undefined}>
  {#if openRow && def}
    <div class="detail">
      <div class="badges">
        <Badge tone={openRow.formVersion === file.version ? 'neutral' : 'warning'}>
          Submitted on version {openRow.formVersion}{openRow.formVersion === file.version ? ' (current)' : `, now v${file.version}`}
        </Badge>
        {#if openRow.shareId}<Badge>via share link</Badge>{/if}
      </div>
      <dl>
        {#each detailCols as c (c.id)}
          {@const text = answerText(c.question, openRow.answers[c.id])}
          {#if c.question || text}
            <div class="qa">
              <dt>{c.label}{#if !c.question}<span class="removed"> · removed question</span>{/if}</dt>
              <dd>{#if text}{text}{:else}<span class="blank">No answer</span>{/if}</dd>
            </div>
          {/if}
        {/each}
      </dl>
    </div>
  {/if}
  {#snippet footer()}
    {#if openRow}
      <Button variant="danger" icon={Trash2} onclick={() => askDelete(openRow)}>Delete</Button>
      <span class="spacer"></span>
      <IconButton icon={ChevronUp} label="Previous response (K)" variant="secondary" disabled={openIndex <= 0} onclick={() => step(-1)} />
      <IconButton icon={ChevronDown} label="Next response (J)" variant="secondary" disabled={openIndex < 0 || openIndex >= rows.length - 1} onclick={() => step(1)} />
    {/if}
  {/snippet}
</Drawer>

<ConfirmDialog
  bind:open={confirmOpen}
  tone="danger"
  title="Delete this response?"
  description="It is removed for good, including from exports. This can't be undone."
  confirmLabel="Delete response"
  onconfirm={doDelete}
/>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-4);
  }
  .title {
    /* Layout width: the title keeps this much room before the actions wrap below it. */
    flex: 1 1 var(--width-panel);
    min-width: 0;
  }
  h1 {
    margin: 0;
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-1);
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .cli-stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    /* Layout width: room for the longest command. */
    width: var(--width-form);
    max-width: 100%;
  }
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--color-border);
  }
  .bar :global([data-slot='tabs-list']) {
    border-bottom: 0;
  }
  .filters {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding-bottom: var(--space-2);
  }
  .f-range {
    /* Layout width: fits "Last 24 hours" and "Version 3 (current)". */
    width: var(--width-tile);
  }
  .f-date {
    width: var(--width-tile);
  }
  .to,
  .count {
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }

  .detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  dl {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: 0;
  }
  .qa {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  dt {
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  dd {
    margin: 0;
    font: var(--type-ui);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
  .blank,
  .removed {
    color: var(--color-fg-subtle);
  }
  .spacer {
    flex: 1;
  }
</style>
