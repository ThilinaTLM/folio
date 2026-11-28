<!--
  The public fill-in page for a form. Used in the share view (/s/<token>) and as the live preview in
  the builder.

    <FormFill form={yamlTextOrParsedDef} state="open" onSubmit={(answers) => ...} />

  - `form`: the `.form.yaml` text or an already parsed `FormDef` (see `parseForm`).
  - `state`: the file's open/closed flag (not part of the YAML). `closes_at` in the YAML closes it too.
  - `onSubmit`: receives `{question_id: value}`; may be async (the button spins, a throw shows an error).
  - `preview`: builder mode. Nothing is sent; the confirmation shows a "Back to form" button.

  Written for guests, often on a phone: display title, body-size description, big tap targets,
  inline errors on blur and on submit (focus jumps to the first one).
-->
<script lang="ts">
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Lock from '@lucide/svelte/icons/lock';
  import { tick } from 'svelte';
  import Markdown from '#lib/app/Markdown.svelte';
  import { Banner, Button, Card, Checkbox, Icon, Progress, RadioGroup, SegmentedControl, Select, TextField } from '#lib/components/index.ts';
  import StarRating from './StarRating.svelte';
  import {
    formatDay as formatDate,
    isClosedByDate,
    parseForm,
    RATING_MAX,
    validateAnswer,
    DEFAULT_SCALE,
    type AnswerValue,
    type Answers,
    type FormDef,
    type FormQuestion,
  } from './schema.ts';

  let {
    form,
    state: formState = 'open',
    onSubmit,
    preview = false,
  }: {
    form: FormDef | string;
    state?: 'open' | 'closed';
    onSubmit?: (answers: Answers) => void | Promise<unknown>;
    preview?: boolean;
  } = $props();

  const OTHER = '__other__';
  /** Forms with at least this many questions get the sticky progress hint. */
  const LONG_FORM = 6;

  const parsed = $derived(typeof form === 'string' ? parseForm(form) : { def: form, issues: [] });
  const def = $derived(parsed.def);

  // Raw control state per question id (strings for text, ids for choices, numbers for scores).
  let raw = $state<Record<string, string | string[] | number | null | undefined>>({});
  let others = $state<Record<string, string>>({});
  let touched = $state<Record<string, boolean>>({});
  let submitting = $state(false);
  let submitted = $state(false);
  let submitError = $state('');
  let root = $state<HTMLElement>();

  const closesAt = $derived(def?.closes_at);
  const closed = $derived(formState === 'closed' || (def ? isClosedByDate(def) : false));
  const hoursLeft = $derived(closesAt ? (Date.parse(closesAt) - Date.now()) / 36e5 : Infinity);

  function answerOf(q: FormQuestion): AnswerValue | undefined {
    const v = raw[q.id];
    switch (q.type) {
      case 'short_text':
      case 'long_text':
      case 'email':
      case 'date': {
        const s = ((v as string) ?? '').trim();
        return s || undefined;
      }
      case 'number': {
        const s = ((v as string) ?? '').trim();
        if (!s) return undefined;
        const n = Number(s);
        return Number.isFinite(n) ? n : s;
      }
      case 'single_choice':
        if (v === OTHER) return others[q.id]?.trim() || OTHER;
        return (v as string) || undefined;
      case 'dropdown':
        return (v as string) || undefined;
      case 'multi_choice': {
        const list = ((v as string[]) ?? []).map((x) => (x === OTHER ? others[q.id]?.trim() || OTHER : x));
        return list.length ? list : undefined;
      }
      case 'rating':
      case 'scale':
        return typeof v === 'number' ? v : undefined;
      case 'yes_no':
        return v === 'yes' ? true : v === 'no' ? false : undefined;
    }
  }

  function errorOf(q: FormQuestion): string | undefined {
    const a = answerOf(q);
    const picked = a === OTHER || (Array.isArray(a) && a.includes(OTHER));
    if (picked) return 'Type your answer in the box.';
    return validateAnswer(q, a);
  }

  const shownError = (q: FormQuestion) => (touched[q.id] ? errorOf(q) : undefined);
  const answered = $derived(def ? def.questions.filter((q) => answerOf(q) !== undefined).length : 0);
  const anyRequired = $derived(def?.questions.some((q) => q.required) ?? false);

  /** Moves focus to the first focusable control of a question. */
  async function focusQuestion(id: string) {
    await tick();
    const el = root?.querySelector<HTMLElement>(`[data-q="${id}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el?.querySelector<HTMLElement>('input:not([type=hidden]):not([tabindex="-1"]), textarea, button, [role=radio]')?.focus({ preventScroll: true });
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (!def || submitting) return;
    for (const q of def.questions) touched[q.id] = true;
    const bad = def.questions.find((q) => errorOf(q));
    if (bad) return void focusQuestion(bad.id);

    const answers: Answers = {};
    for (const q of def.questions) {
      const a = answerOf(q);
      if (a !== undefined) answers[q.id] = a;
    }
    submitError = '';
    submitting = true;
    try {
      await onSubmit?.(answers);
      submitted = true;
      root?.scrollIntoView({ block: 'start' });
    } catch (err) {
      submitError = err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.';
    } finally {
      submitting = false;
    }
  }

  function reset() {
    raw = {};
    others = {};
    touched = {};
    submitted = false;
    submitError = '';
  }

  /** Blur = focus left the whole question (not just moved between its options). */
  function leave(e: FocusEvent, q: FormQuestion) {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) touched[q.id] = true;
  }

  const scaleSteps = (q: FormQuestion) => {
    const min = q.min ?? DEFAULT_SCALE.min;
    const max = q.max ?? DEFAULT_SCALE.max;
    return Array.from({ length: max - min + 1 }, (_, i) => String(min + i));
  };

  function toggleMulti(q: FormQuestion, id: string, on: boolean) {
    const cur = (raw[q.id] as string[] | undefined) ?? [];
    raw[q.id] = on ? [...cur.filter((x) => x !== id), id] : cur.filter((x) => x !== id);
  }
  const has = (q: FormQuestion, id: string) => ((raw[q.id] as string[] | undefined) ?? []).includes(id);
</script>

<div class="fill" bind:this={root}>
  {#if !def}
    <Banner tone="danger" title="This form can't be shown">
      {parsed.issues[0]?.message}{parsed.issues[0]?.line ? ` (line ${parsed.issues[0].line})` : ''}
    </Banner>
  {:else}
    <header class="head">
      <h1>{def.title}</h1>
      {#if def.description}<Markdown source={def.description} class="lede" />{/if}
      {#if !closed && !submitted}
        <div class="notes">
          {#if closesAt}
            <span class="note" data-urgent={hoursLeft < 48 ? '' : undefined}>
              <Icon icon={CalendarClock} size="sm" />
              {hoursLeft < 48 ? 'Closes soon:' : 'Open until'}
              {formatDate(closesAt)}
            </span>
          {/if}
          {#if anyRequired}<span class="note"><span class="star" aria-hidden="true">*</span> Required</span>{/if}
        </div>
      {/if}
    </header>

    {#if closed}
      <Card class="panel state" padding="panel">
        <span class="badge" data-tone="muted"><Icon icon={Lock} size="md" /></span>
        <h2>This form is closed</h2>
        <p>
          {#if closesAt && isClosedByDate(def)}It stopped accepting responses on {formatDate(closesAt)}.{:else}It isn't accepting
            responses right now.{/if}
          If you think that's a mistake, ask whoever sent you the link.
        </p>
      </Card>
    {:else if submitted}
      <Card class="panel state" padding="panel" role="status">
        <span class="badge" data-tone="success"><Icon icon={CircleCheck} size="md" /></span>
        <Markdown source={def.confirmation || '**Thanks!** Your response has been recorded.'} class="confirm" />
        {#if preview}
          <p class="preview-note">Preview only: nothing was saved.</p>
        {/if}
        <Button variant="secondary" onclick={reset}>{preview ? 'Back to form' : 'Submit another response'}</Button>
      </Card>
    {:else}
      <form class="questions" novalidate onsubmit={submit}>
        {#if def.questions.length >= LONG_FORM}
          <div class="progress">
            <Progress size="sm" value={(answered / def.questions.length) * 100} label="{answered} of {def.questions.length} answered" />
          </div>
        {/if}

        {#each def.questions as q, i (q.id)}
          {@const err = shownError(q)}
          {@const helpId = `${q.id}-help`}
          {@const errId = `${q.id}-err`}
          <Card class="panel" padding="panel" data-q={q.id} onfocusout={(e: FocusEvent) => leave(e, q)}>
            <div class="q-head">
              <div class="q-label" id="{q.id}-label">
                <span class="num" aria-hidden="true">{i + 1}</span>
                <span>{q.label}{#if q.required}<span class="star" aria-hidden="true"> *</span><span class="visually-hidden"> (required)</span>{/if}</span>
              </div>
              {#if q.help}<Markdown source={q.help} class="help" />{/if}
            </div>

            <div class="q-body" role="group" aria-labelledby="{q.id}-label" aria-describedby={err ? errId : q.help ? helpId : undefined}>
              {#if q.type === 'short_text' || q.type === 'email' || q.type === 'number' || q.type === 'date'}
                <TextField
                  aria-label={q.label}
                  type={q.type === 'short_text' ? 'text' : q.type}
                  autocomplete={q.type === 'email' ? 'email' : q.id === 'name' ? 'name' : 'off'}
                  placeholder={q.type === 'email' ? 'name@example.com' : q.type === 'number' ? '0' : undefined}
                  error={err}
                  bind:value={() => (raw[q.id] as string) ?? '', (v) => (raw[q.id] = v)}
                />
              {:else if q.type === 'long_text'}
                <TextField
                  multiline
                  rows={4}
                  aria-label={q.label}
                  error={err}
                  bind:value={() => (raw[q.id] as string) ?? '', (v) => (raw[q.id] = v)}
                />
              {:else if q.type === 'dropdown'}
                <Select
                  aria-label={q.label}
                  error={err}
                  options={q.options?.map((o) => ({ value: o.id, label: o.label })) ?? []}
                  bind:value={() => (raw[q.id] as string) ?? null, (v) => (raw[q.id] = v)}
                />
              {:else if q.type === 'single_choice'}
                <RadioGroup
                  variant="tile"
                  aria-labelledby="{q.id}-label"
                  options={[...(q.options ?? []).map((o) => ({ value: o.id, label: o.label })), ...(q.allow_other ? [{ value: OTHER, label: 'Other' }] : [])]}
                  bind:value={() => (raw[q.id] as string) ?? null, (v) => (raw[q.id] = v)}
                />
                {#if q.allow_other && raw[q.id] === OTHER}
                  <TextField aria-label="Other: {q.label}" placeholder="Your answer" bind:value={() => others[q.id] ?? '', (v) => (others[q.id] = v)} />
                {/if}
              {:else if q.type === 'multi_choice'}
                <div class="choices">
                  {#each q.options ?? [] as o (o.id)}
                    <Checkbox variant="tile" bind:checked={() => has(q, o.id), (on) => toggleMulti(q, o.id, on === true)}>{o.label}</Checkbox>
                  {/each}
                  {#if q.allow_other}
                    <Checkbox variant="tile" bind:checked={() => has(q, OTHER), (on) => toggleMulti(q, OTHER, on === true)}>Other</Checkbox>
                  {/if}
                </div>
                {#if q.allow_other && has(q, OTHER)}
                  <TextField aria-label="Other: {q.label}" placeholder="Your answer" bind:value={() => others[q.id] ?? '', (v) => (others[q.id] = v)} />
                {/if}
              {:else if q.type === 'rating'}
                <div class="rating">
                  <StarRating
                    label={q.label}
                    max={q.max ?? RATING_MAX}
                    bind:value={() => (raw[q.id] as number | null) ?? null, (v) => (raw[q.id] = v ?? undefined)}
                  />
                </div>
              {:else if q.type === 'scale'}
                <div class="scale">
                  <SegmentedControl
                    aria-label={q.label}
                    options={scaleSteps(q).map((n) => ({ value: n, label: n }))}
                    bind:value={() => (typeof raw[q.id] === 'number' ? String(raw[q.id]) : null), (v) => (raw[q.id] = v == null ? undefined : Number(v))}
                  />
                  {#if q.min_label || q.max_label}
                    <div class="ends" aria-hidden="true"><span>{q.min_label}</span><span>{q.max_label}</span></div>
                  {/if}
                </div>
              {:else if q.type === 'yes_no'}
                <div class="yesno">
                  <SegmentedControl
                    aria-label={q.label}
                    options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]}
                    bind:value={() => (raw[q.id] as string) ?? null, (v) => (raw[q.id] = v ?? undefined)}
                  />
                </div>
              {/if}

              {#if err && !['short_text', 'email', 'number', 'date', 'long_text', 'dropdown'].includes(q.type)}
                <p class="err" id={errId} role="alert"><Icon icon={CircleAlert} size="sm" />{err}</p>
              {/if}
            </div>
          </Card>
        {/each}

        {#if submitError}
          <Banner tone="danger" title="Your response wasn't sent">{submitError}</Banner>
        {/if}

        <footer class="actions">
          <Button type="submit" variant="primary" loading={submitting}>Submit</Button>
          {#if preview}<span class="preview-note">Preview: submitting sends nothing.</span>{/if}
        </footer>
      </form>
    {/if}
  {/if}
</div>

<style>
  .fill {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    /* Layout width: a comfortable single column for reading and tapping. */
    max-width: var(--width-reading);
    margin-inline: auto;
  }
  .head {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  h1 {
    margin: 0;
    font: var(--type-display);
    letter-spacing: var(--tracking-display);
    overflow-wrap: anywhere;
  }
  .notes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
  }
  .note {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .note[data-urgent] {
    color: var(--color-warning);
  }
  .star {
    color: var(--color-danger);
  }

  .questions {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .progress {
    position: sticky;
    top: 0;
    z-index: var(--z-sticky);
    padding-block: var(--space-2);
    /* The host can match its own background (the builder preview sits on a recessed panel). */
    background: var(--fill-bg, var(--color-bg));
  }
  .fill :global(.panel) {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    /* The sticky progress bar must not cover a question that scrolls into view. */
    scroll-margin-top: var(--space-12);
  }

  .q-head {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .q-label {
    display: flex;
    gap: var(--space-3);
    font: var(--type-body);
    font-weight: var(--weight-strong);
    overflow-wrap: anywhere;
  }
  .num {
    flex: none;
    min-width: var(--icon-md);
    font: var(--type-label);
    line-height: var(--space-6);
    color: var(--color-fg-subtle);
    font-variant-numeric: tabular-nums;
  }
  .fill :global(.help.prose) {
    font: var(--type-ui);
    color: var(--color-fg-muted);
    /* Aligns with the label text, past the number. */
    padding-inline-start: calc(var(--icon-md) + var(--space-3));
  }
  .fill :global(.lede.prose) {
    color: var(--color-fg-muted);
  }
  .q-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-inline-start: calc(var(--icon-md) + var(--space-3));
  }

  /* Checkbox tiles (RadioGroup variant="tile" lays out its own rows). */
  .fill :global(.choices) {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .scale,
  .yesno {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .scale :global([data-slot='segmented-control']),
  .yesno :global([data-slot='segmented-control']) {
    display: flex;
    width: 100%;
  }
  .scale :global([data-slot='segmented-control-item']),
  .yesno :global([data-slot='segmented-control-item']) {
    flex: 1;
    justify-content: center;
    min-width: 0;
    padding-inline: 0;
  }
  .ends {
    display: flex;
    justify-content: space-between;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }

  .err {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    margin: 0;
    font: var(--type-ui);
    color: var(--color-danger);
  }

  .actions {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding-block: var(--space-2);
  }
  .actions :global([data-slot='button']) {
    min-width: var(--width-tile);
  }
  .preview-note {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-subtle);
  }

  .fill :global(.state) {
    align-items: flex-start;
    gap: var(--space-4);
  }
  :global(.state) h2 {
    margin: 0;
    font: var(--type-heading);
  }
  :global(.state) p {
    margin: 0;
    font: var(--type-body);
    color: var(--color-fg-muted);
  }
  .badge {
    display: grid;
    place-items: center;
    width: var(--control-md);
    height: var(--control-md);
    border-radius: var(--radius-full);
  }
  .badge[data-tone='success'] {
    background: var(--color-success-subtle);
    color: var(--color-success);
  }
  .badge[data-tone='muted'] {
    background: var(--color-bg-subtle);
    color: var(--color-fg-muted);
  }
</style>
