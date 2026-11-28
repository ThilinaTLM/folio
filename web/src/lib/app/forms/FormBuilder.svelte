<!--
  Form builder: "Questions" (cards) and "YAML" (CodeMirror) edit the same definition and stay in sync
  both ways; the guest view (FormFill) previews it live. Save = a new version of the file.

  Sync model: `yamlText` is what gets saved. Card edits mutate `def`, and an effect re-serialises it into
  `yamlText`. YAML edits are parsed; a valid result replaces `def`. `lastJson` remembers which def the
  text already matches, so the two effects never ping-pong (and untouched YAML keeps its formatting).
-->
<script lang="ts">
  import Bot from '@lucide/svelte/icons/bot';
  import Code from '@lucide/svelte/icons/code-xml';
  import Eye from '@lucide/svelte/icons/eye';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Plus from '@lucide/svelte/icons/plus';
  import Table2 from '@lucide/svelte/icons/table-2';
  import { toast } from '@ui-sdk/svelte/toast';
  import { onMount } from 'svelte';
  import { copyText } from '#lib/app/actions.ts';
  import { defineShortcut } from '#lib/app/shortcuts.ts';
  import CodeEditor from '#lib/app/viewers/CodeEditor.svelte';
  import { Badge, Banner, Breadcrumbs, Button, Card, Drawer, FileIcon, Icon, type MenuEntry, Popover, SegmentedControl, Switch, Tabs, TextField } from '#lib/components/index.ts';
  import Menu from '#lib/components/Menu.svelte';
  import { store, type FileItem } from '#lib/mock/index.ts';
  import CliCommand from './CliCommand.svelte';
  import FormFill from './FormFill.svelte';
  import QuestionCard from './QuestionCard.svelte';
  import {
    TYPE_LABEL,
    QUESTION_TYPES,
    emptyQuestion,
    idFromLabel,
    parseForm,
    toYaml,
    type FormDef,
    type QuestionType,
  } from './schema.ts';
  import { Sortable, moveItem } from './sortable.svelte.ts';
  import { TYPE_ICON } from './typeIcons.ts';

  let { file }: { file: FileItem } = $props();

  // ---- state ---------------------------------------------------------------------------------
  // The page keys this component by file id, so reading `file` once is intended.
  // svelte-ignore state_referenced_locally
  const initial = store.content(file.id) ?? '';
  const first = parseForm(initial);

  let yamlText = $state(initial);
  let baseline = $state(initial);
  // svelte-ignore state_referenced_locally
  let def = $state<FormDef>(first.def ?? { title: file.name, questions: [] });
  let mode = $state<string | null>(first.def ? 'questions' : 'yaml');
  let previewOpen = $state(false);
  // svelte-ignore state_referenced_locally
  let lastJson = JSON.stringify(def);
  /** Questions whose id still follows the label (created in this session). */
  const fresh = new Set<string>();

  const parsed = $derived(parseForm(yamlText));
  const issues = $derived(parsed.issues);
  const dirty = $derived(yamlText !== baseline);
  // The preview keeps showing the last valid definition while the YAML is broken.
  // svelte-ignore state_referenced_locally
  let lastValid = $state<FormDef>(first.def ?? def);
  $effect(() => {
    if (parsed.def) lastValid = parsed.def;
  });
  const yamlBroken = $derived(!parsed.def && issues.some((i) => !i.path || i.path === ''));

  // Cards -> YAML
  $effect(() => {
    const json = JSON.stringify($state.snapshot(def));
    if (json === lastJson) return;
    lastJson = json;
    yamlText = toYaml($state.snapshot(def) as FormDef);
  });
  // YAML -> cards (only while the YAML tab is where the user types)
  $effect(() => {
    if (mode !== 'yaml') return;
    const r = parseForm(yamlText);
    if (!r.def) return;
    const json = JSON.stringify(r.def);
    if (json !== lastJson) {
      lastJson = json;
      def = r.def;
    }
  });

  const issuesFor = (i: number) => issues.filter((x) => x.path.startsWith(`questions.${i}.`) || x.path === `questions.${i}`);
  const topIssues = $derived(issues.filter((x) => !x.path.startsWith('questions.') || x.path === 'questions'));

  // ---- question operations -------------------------------------------------------------------
  const takenIds = (except?: number) => def.questions.filter((_, i) => i !== except).map((q) => q.id);

  function addQuestion(type: QuestionType) {
    const q = emptyQuestion(type, takenIds());
    fresh.add(q.id);
    def.questions.push(q);
    focusLabel(def.questions.length - 1);
  }
  function relabel(i: number, label: string) {
    const q = def.questions[i];
    if (!q || !fresh.has(q.id)) return;
    const next = idFromLabel(label, takenIds(i));
    fresh.delete(q.id);
    fresh.add(next);
    q.id = next;
  }
  function duplicate(i: number) {
    const src = $state.snapshot(def.questions[i]) as FormDef['questions'][number];
    const copy = { ...structuredClone(src), id: idFromLabel(src.id, takenIds()), label: `${src.label} (copy)` };
    fresh.add(copy.id);
    def.questions.splice(i + 1, 0, copy);
    focusLabel(i + 1);
  }
  function remove(i: number) {
    const [gone] = def.questions.splice(i, 1);
    const snap = $state.snapshot(gone) as FormDef['questions'][number];
    toast(`Deleted “${snap.label}”`, {
      action: { label: 'Undo', onAction: () => def.questions.splice(Math.min(i, def.questions.length), 0, snap) },
    });
  }
  async function focusLabel(i: number) {
    await new Promise((r) => setTimeout(r));
    const input = document.querySelector<HTMLInputElement>(`input[aria-label="Question ${i + 1} label"]`);
    input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input?.focus();
    input?.select();
  }
  const sort = new Sortable('questions', (from, to) => moveItem(def.questions, from, to));

  const addItems: MenuEntry[] = QUESTION_TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t], icon: TYPE_ICON[t] }));

  // ---- details -------------------------------------------------------------------------------
  /** `closes_at` <-> `datetime-local` (local time on screen, ISO UTC in the file). */
  const toLocalInput = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(+d)) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  function setCloses(v: string) {
    def.closes_at = v ? new Date(v).toISOString().replace('.000', '') : undefined;
  }

  function setState(v: string | null) {
    if (v !== 'open' && v !== 'closed') return;
    store.setFormState(file.id, v);
    toast(v === 'closed' ? 'Form closed' : 'Form open', { description: 'Takes effect immediately and creates no new version.' });
  }

  // ---- save ----------------------------------------------------------------------------------
  const canSave = $derived(dirty && !!parsed.def);
  const nextVersion = $derived(file.version + 1);
  const path = $derived(store.pathOf(file));

  function save() {
    if (!canSave) {
      if (dirty) toast.error('Fix the errors first', { description: `${issues.length} problem${issues.length === 1 ? '' : 's'} in the form.` });
      return;
    }
    store.setContent(file.id, yamlText, 'Edited in the form builder');
    baseline = yamlText;
    toast(`Saved as version ${file.version}`, { description: 'Existing responses keep the version they were submitted against.' });
  }
  function discard() {
    yamlText = baseline;
    const r = parseForm(baseline);
    if (r.def) {
      lastJson = JSON.stringify(r.def);
      def = r.def;
    }
  }

  onMount(() => defineShortcut({ keys: 'mod+s', description: 'Save form (new version)', group: 'Form', run: (e) => (e.preventDefault(), save()), allowInInput: true }));

  const crumbs = $derived([
    ...store.ancestors(file).map((f) => ({ label: f.id === store.rootId ? 'My files' : f.name, href: store.hrefOf(f) })),
    { label: file.name, href: store.hrefOf(file) },
    { label: 'Edit form' },
  ]);
  const responseCount = $derived(store.responsesOf(file.id).length);
  const modeTabs = $derived([
    { value: 'questions', label: 'Questions', icon: ListChecks, count: def.questions.length, disabled: yamlBroken && mode === 'yaml' },
    { value: 'yaml', label: 'YAML', icon: Code, count: issues.length || undefined },
  ]);
</script>

<svelte:head><title>Edit {file.name} · folio</title></svelte:head>

<div class="builder">
  <Breadcrumbs items={crumbs} />
  <header class="head">
    <FileIcon kind="form" name={file.name} size={40} />
    <div class="title">
      <h1>{def.title || file.name}</h1>
      <div class="meta">
        <Badge>v{file.version}</Badge>
        <Badge tone={file.state === 'closed' ? 'neutral' : 'success'} dot>{file.state === 'closed' ? 'Closed' : 'Open'}</Badge>
        {#if dirty}<Badge tone="warning">Unsaved changes</Badge>{/if}
      </div>
    </div>
    <div class="actions">
      <Popover variant="ghost" title="For agents" align="end">
        {#snippet trigger()}<Icon icon={Bot} size="sm" />For agents{/snippet}
        <div class="cli-stack">
          <CliCommand label="Check this file before pushing it" command="folio form validate {path}" />
          <CliCommand label="Push the edited definition (creates a new version)" command="folio push {file.name} {path}" />
          <CliCommand label="Print a sample form to start from" command="folio template form" />
          <CliCommand label="Stop or resume accepting responses" command="folio form close {path}" />
        </div>
      </Popover>
      <Button variant="ghost" icon={Table2} href="/forms/{file.id}/responses">Responses <Badge count>{responseCount}</Badge></Button>
      <Button class="preview-btn" variant="secondary" icon={Eye} onclick={() => (previewOpen = true)}>Preview</Button>
      <Button variant="ghost" disabled={!dirty} onclick={discard}>Discard</Button>
      <Button variant="primary" disabled={!canSave} onclick={save}>
        Save as v{nextVersion}
      </Button>
    </div>
  </header>

  <div class="layout">
    <section class="editor" aria-label="Form editor">
      <Tabs aria-label="Editor mode" items={modeTabs} bind:value={mode} />

      {#if mode === 'questions'}
        <div class="stack">
          <Card>
            <div class="fields">
              <TextField
                label="Title"
                error={topIssues.find((x) => x.path === 'title')?.message}
                bind:value={() => def.title, (v) => (def.title = v)}
              />
              <TextField
                label="Description"
                description="Markdown. Shown under the title."
                multiline
                rows={3}
                bind:value={() => def.description ?? '', (v) => (def.description = v || undefined)}
              />
            </div>
          </Card>

          {#each def.questions as q, i (i)}
            <div class="qwrap" {...sort.row(i)}>
              <QuestionCard
                bind:q={def.questions[i]}
                index={i}
                issues={issuesFor(i)}
                handleProps={sort.handle(i, def.questions.length)}
                onlabel={(l) => relabel(i, l)}
                onduplicate={() => duplicate(i)}
                ondelete={() => remove(i)}
              />
            </div>
          {:else}
            <Card><p class="empty">No questions yet. Add the first one below.</p></Card>
          {/each}

          <div class="add">
            <Menu label="Add question" icon={Plus} variant="secondary" items={addItems} onAction={(v) => addQuestion(v as QuestionType)} />
          </div>

          <Card>
            <div class="fields">
              <h2>When people submit</h2>
              <TextField
                label="Confirmation message"
                description="Markdown. Shown after a response is sent."
                multiline
                rows={3}
                placeholder="Thanks! Your response has been recorded."
                bind:value={() => def.confirmation ?? '', (v) => (def.confirmation = v || undefined)}
              />
              <div class="row">
                <TextField
                  label="Closes at"
                  type="datetime-local"
                  description="Optional. After this the form stops accepting responses."
                  error={topIssues.find((x) => x.path === 'closes_at')?.message}
                  bind:value={() => toLocalInput(def.closes_at), setCloses}
                />
                <div class="state">
                  <span class="field-label" id="state-label">Status</span>
                  <SegmentedControl
                    aria-label="Form status"
                    options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]}
                    value={file.state ?? 'open'}
                    onValueChange={setState}
                  />
                  <span class="hint">Applies right away, without saving a version.</span>
                </div>
              </div>
            </div>
          </Card>
        </div>
      {:else}
        <div class="yaml">
          <div class="code">
            <CodeEditor
              bind:value={yamlText}
              language="yaml"
              label="Form YAML"
              onsave={save}
              errorLines={issues.flatMap((i) => (i.line ? [i.line] : []))}
            />
          </div>
          {#if issues.length}
            <Banner tone="danger" title={issues.length === 1 ? '1 problem' : `${issues.length} problems`}>
              <ul class="issues">
                {#each issues.slice(0, 5) as issue}
                  <li>{#if issue.line}<code>Line {issue.line}</code>{/if} {issue.message}</li>
                {/each}
                {#if issues.length > 5}<li>…and {issues.length - 5} more</li>{/if}
              </ul>
              {#if yamlBroken}<p class="fix">The Questions tab is off until the YAML parses.</p>{/if}
            </Banner>
          {:else}
            <p class="ok">Valid. Run <code>folio form validate</code> for the same check from the terminal.</p>
          {/if}
        </div>
      {/if}
    </section>

    <aside class="preview" aria-label="Live preview">
      <div class="preview-head">
        <Icon icon={Eye} size="sm" />
        <span>Live preview</span>
        {#if !parsed.def}<Badge tone="warning">Showing last valid version</Badge>{/if}
      </div>
      <div class="preview-body">
        <FormFill form={lastValid} state={file.state} preview />
      </div>
    </aside>
  </div>
</div>

<Drawer bind:open={previewOpen} title="Preview" description="What guests see.">
  {#if previewOpen}<FormFill form={lastValid} state={file.state} preview />{/if}
</Drawer>

<style>
  .builder {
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
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-1);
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

  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-6);
    align-items: start;
  }
  .editor {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .fields h2 {
    margin: 0;
    font: var(--type-heading);
  }
  .row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(var(--width-panel), 1fr));
    gap: var(--space-4);
    align-items: start;
  }
  .state {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    align-items: flex-start;
  }
  .field-label {
    font: var(--type-label);
  }
  .hint {
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .empty {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .add {
    display: flex;
  }
  .qwrap {
    position: relative;
    border-radius: var(--radius-lg);
  }
  .qwrap:focus-within :global([data-slot='card']) {
    border-color: var(--color-accent);
  }
  .qwrap[data-sort-dragging] {
    opacity: 0.5;
  }
  /* Insertion line where the dragged question will land. */
  .qwrap[data-sort-over]::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    height: 2px; /* focus-ring weight */
    background: var(--color-accent);
    border-radius: var(--radius-full);
  }
  .qwrap[data-sort-over='before']::after {
    top: calc(var(--space-4) / -2 - 1px);
  }
  .qwrap[data-sort-over='after']::after {
    bottom: calc(var(--space-4) / -2 - 1px);
  }

  .yaml {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .code {
    /* Layout height: a tall editor that still leaves the problems list in view. */
    height: max(24rem, 60dvh);
  }
  .issues {
    margin: 0;
    padding-inline-start: var(--space-4);
  }
  .issues code,
  .ok code {
    font: var(--type-code);
  }
  .fix {
    margin: var(--space-2) 0 0;
  }
  .ok {
    margin: 0;
    font: var(--type-ui);
    color: var(--color-success);
  }

  .preview {
    display: none;
    flex-direction: column;
    min-width: 0;
    /* Stays in view while the question list scrolls. Layout height: the viewport minus top bar and gutters. */
    position: sticky;
    top: 0;
    max-height: calc(100dvh - var(--space-12) - var(--space-12));
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    overflow: hidden;
  }
  .preview-head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-border);
    font: var(--type-label);
    color: var(--color-fg-muted);
  }
  .preview-body {
    --fill-bg: var(--color-bg-subtle);
    padding: var(--space-6);
    overflow: auto;
  }
  .builder :global(.preview-btn) {
    display: inline-flex;
  }

  /* Layout breakpoint: two columns once the editor and the preview both fit comfortably. */
  @media (min-width: 75rem) {
    .layout {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }
    .preview {
      display: flex;
    }
    .builder :global(.preview-btn) {
      display: none;
    }
  }
</style>
