<!-- Per-question summaries: bars for choices, average + distribution for rating/scale, latest text answers. -->
<script lang="ts">
  import { Card, Icon } from '#lib/components/index.ts';
  import { relativeTime } from '#lib/app/format.ts';
  import type { FormResponse } from '#lib/mock/index.ts';
  import { summarize, type Summary } from './responses.ts';
  import { TYPE_LABEL, hasOptions, type FormDef } from './schema.ts';
  import StarRating from './StarRating.svelte';
  import { TYPE_ICON } from './typeIcons.ts';

  let { def, responses }: { def: FormDef; responses: FormResponse[] } = $props();

  const summaries = $derived(def.questions.map((q) => summarize(q, responses)));
  let expanded = $state<Record<string, boolean>>({});
  const LATEST = 5;

  const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const max = (s: Summary) => Math.max(1, ...(s.tallies ?? []).map((t) => t.count));
  const stats = (s: Summary) => {
    const nums = responses.map((r) => r.answers[s.question.id]).filter((v): v is number => typeof v === 'number');
    return { min: Math.min(...nums), max: Math.max(...nums) };
  };
</script>

<div class="grid">
  {#each summaries as s (s.question.id)}
    {@const q = s.question}
    {@const bars = hasOptions(q.type) || q.type === 'yes_no'}
    <Card>
      <article class="card" aria-label={q.label}>
        <header>
          <Icon icon={TYPE_ICON[q.type]} size="sm" />
          <h3>{q.label}</h3>
        </header>
        <p class="meta">{TYPE_LABEL[q.type]} · {s.answered} of {responses.length} answered</p>

        {#if !s.answered}
          <p class="none">No answers yet.</p>
        {:else if bars}
          <ul class="bars">
            {#each s.tallies ?? [] as t (t.value)}
              <li>
                <span class="name" title={t.label}>{t.label}</span>
                <span class="track"><span class="fill" style:width="{pct(t.count, s.answered)}%"></span></span>
                <span class="num">{t.count} <span class="pct">{pct(t.count, s.answered)}%</span></span>
              </li>
            {/each}
          </ul>
        {:else if q.type === 'rating' || q.type === 'scale'}
          <div class="avg">
            <span class="big">{fmt(Math.round((s.average ?? 0) * 10) / 10)}</span>
            <span class="of">/ {q.max ?? (q.type === 'rating' ? 5 : 10)}</span>
            {#if q.type === 'rating'}<StarRating readOnly size="sm" value={s.average ?? 0} max={q.max ?? 5} label="Average rating" />{/if}
          </div>
          <div class="hist" role="img" aria-label="Distribution: {(s.tallies ?? []).map((t) => `${t.label}: ${t.count}`).join(', ')}">
            {#each s.tallies ?? [] as t (t.value)}
              <div class="col" title="{t.count} × {t.label}">
                <span class="count">{t.count || ''}</span>
                <span class="column"><span class="fill" style:height="{pct(t.count, max(s))}%"></span></span>
                <span class="tick">{t.label}</span>
              </div>
            {/each}
          </div>
        {:else if q.type === 'number'}
          <div class="stats">
            <div><span class="big">{fmt(Math.round((s.average ?? 0) * 10) / 10)}</span><span class="label">average</span></div>
            <div><span class="big">{fmt(stats(s).min)}</span><span class="label">lowest</span></div>
            <div><span class="big">{fmt(stats(s).max)}</span><span class="label">highest</span></div>
          </div>
        {/if}

        {#if s.latest?.length && q.type !== 'number'}
          {@const shown = expanded[q.id] ? s.latest : s.latest.slice(0, LATEST)}
          <div class="latest">
            {#if bars}<span class="sub">Other answers</span>{:else if s.latest.length > 0}<span class="sub">Latest answers</span>{/if}
            <ul>
              {#each shown as a}
                <li><span class="quote">{a.text}</span><span class="when">{relativeTime(a.at)}</span></li>
              {/each}
            </ul>
            {#if s.latest.length > LATEST}
              <button type="button" class="more" onclick={() => (expanded[q.id] = !expanded[q.id])}>
                {expanded[q.id] ? 'Show fewer' : `Show all ${s.latest.length}`}
              </button>
            {/if}
          </div>
        {/if}
      </article>
    </Card>
  {/each}
</div>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--width-form)), 1fr));
    gap: var(--space-4);
    align-items: start;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--color-fg-muted);
  }
  h3 {
    margin: 0;
    font: var(--type-label);
    color: var(--color-fg);
    overflow-wrap: anywhere;
  }
  .meta {
    margin: calc(var(--space-2) * -1) 0 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .none {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }

  .bars {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .bars li {
    display: grid;
    grid-template-columns: minmax(0, 7rem) minmax(0, 1fr) 4.5rem; /* chart columns: label, bar, count (intrinsic) */
    align-items: center;
    gap: var(--space-3);
    font: var(--type-ui);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .track {
    height: var(--space-2);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-full);
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    background: var(--color-accent);
    border-radius: var(--radius-full);
    transition: width var(--duration-slow) var(--ease-standard), height var(--duration-slow) var(--ease-standard);
  }
  .num {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }
  .pct {
    color: var(--color-fg-subtle);
    font: var(--type-caption);
  }

  .avg {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
  }
  .avg :global(.stars) {
    align-self: center;
    margin-inline-start: var(--space-2);
  }
  .big {
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
  }
  .of {
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .hist {
    display: flex;
    align-items: stretch;
    gap: var(--space-1);
  }
  .col {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    min-width: 0;
  }
  .count,
  .tick {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    font-variant-numeric: tabular-nums;
    min-height: var(--space-4);
  }
  .column {
    display: flex;
    align-items: flex-end;
    width: 100%;
    /* Intrinsic geometry: the plot is two rows of controls tall. */
    height: calc(var(--control-md) * 2);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-sm);
    overflow: hidden;
  }
  .column .fill {
    width: 100%;
    border-radius: 0;
  }

  .stats {
    display: flex;
    gap: var(--space-6);
  }
  .stats div {
    display: flex;
    flex-direction: column;
  }
  .label {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }

  .latest {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .sub {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .latest ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .latest li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-md);
    font: var(--type-ui);
  }
  .quote {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .when {
    flex: none;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    white-space: nowrap;
  }
  .more {
    align-self: flex-start;
    padding: 0;
    background: none;
    border: 0;
    font: var(--type-ui);
    color: var(--color-accent-text);
    cursor: pointer;
  }
  .more:hover {
    text-decoration: underline;
  }
</style>
