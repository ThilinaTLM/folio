<!--
  A shared file. Uses the same viewers as the file page (lib/app/viewers): read-only by default, with line and
  cell comment anchors on comment/edit links, and a Read/Edit toggle (markdown, sheet, html) on edit links.
  Forms render with FormFill and submit to the store under the share id.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Download from '@lucide/svelte/icons/download';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Save from '@lucide/svelte/icons/save';
  import { toast } from '@ui-sdk/svelte/toast';
  import { download } from '#lib/app/actions.ts';
  import { formatSize, relativeTime } from '#lib/app/format.ts';
  import { FormFill, type Answers } from '#lib/app/forms/index.ts';
  import CodeEditor from '#lib/app/viewers/CodeEditor.svelte';
  import DiagramViewer from '#lib/app/viewers/DiagramViewer.svelte';
  import GenericViewer from '#lib/app/viewers/GenericViewer.svelte';
  import HtmlViewer from '#lib/app/viewers/HtmlViewer.svelte';
  import MarkdownViewer from '#lib/app/viewers/MarkdownViewer.svelte';
  import SheetViewer from '#lib/app/viewers/SheetViewer.svelte';
  import { parseRange, resolveAnchor, type ResolvedAnchor, type Sel } from '#lib/app/viewers/anchors.ts';
  import { parseCsv } from '#lib/app/viewers/csv.ts';
  import { Button, SegmentedControl } from '#lib/components/index.ts';
  import FileIcon from '#lib/components/FileIcon.svelte';
  import { store, type FileItem, type Share } from '#lib/mock/index.ts';
  import GuestComments from './GuestComments.svelte';

  let { file, share }: { file: FileItem; share: Share } = $props();

  const text = $derived(store.content(file.id));
  const isForm = $derived(file.kind === 'form');
  const canComment = $derived(share.permission !== 'view' && !isForm);
  const canEdit = $derived(share.permission === 'edit' && (file.kind === 'markdown' || file.kind === 'sheet' || file.kind === 'html'));

  // ---- editing (edit links): a draft saved as a new version ---------------------------------
  let editing = $state(false);
  let layout = $state('split');
  let draft = $state('');
  let saving = $state(false);
  const dirty = $derived(editing && draft !== (text ?? ''));
  const source = $derived(editing ? draft : (text ?? ''));

  function setMode(v: string | null) {
    if (!v || (v === 'edit') === editing) return;
    if (v === 'edit') draft = text ?? '';
    editing = v === 'edit';
  }
  async function save() {
    if (!dirty || saving) return;
    saving = true;
    await new Promise((r) => setTimeout(r, 400)); // the mock has no network; this shows the state
    store.setContent(file.id, draft, 'Edited through a share link');
    saving = false;
    toast(`Saved as v${file.version}`);
  }

  // ---- comment anchors (same model as the file page) -----------------------------------------
  let selection = $state<Sel | null>(null);
  let activeId = $state<string | null>(null);
  let reveal = $state(0);
  let panel = $state<GuestComments>();

  const threads = $derived(store.threads(file.id));
  const sheetSize = $derived.by(() => {
    if (file.kind !== 'sheet' || text === undefined) return undefined;
    const g = parseCsv(text);
    return { rows: g.length, cols: Math.max(1, ...g.map((r) => r.length)) };
  });
  const resolved = $derived(new Map<string, ResolvedAnchor>(threads.map((t) => [t.root.id, resolveAnchor(t.root, text, file.version, sheetSize)])));
  const open = $derived(threads.filter((t) => !t.root.resolvedAt));
  const lineRanges = $derived(
    open.flatMap((t) => {
      const a = resolved.get(t.root.id)?.anchor;
      return a?.type === 'lines' ? [{ start: a.start, end: a.end }] : [];
    }),
  );
  const cellRanges = $derived(
    open.flatMap((t) => {
      const a = resolved.get(t.root.id)?.anchor;
      return a?.type === 'cells' ? [a.range] : [];
    }),
  );
  const elementPins = $derived(
    threads.flatMap((t) => {
      const a = t.root.anchor;
      return a?.type === 'element' ? [{ id: a.id, resolved: !!t.root.resolvedAt }] : [];
    }),
  );
  const activeAnchor = $derived(activeId ? resolved.get(activeId)?.anchor : undefined);
  const activeLines = $derived(activeAnchor?.type === 'lines' ? { start: activeAnchor.start, end: activeAnchor.end } : null);
  const activeCells = $derived(activeAnchor?.type === 'cells' && parseRange(activeAnchor.range) ? activeAnchor.range : null);
  const startComment = () => panel?.focusComposer();

  // The same component is reused when moving between files of a folder share.
  $effect(() => {
    void file.id;
    untrack(() => {
      editing = false;
      selection = null;
      activeId = null;
    });
  });

  function submit(answers: Answers) {
    store.submitResponse(file.id, answers as never, share.id);
  }
</script>

<div class="file" data-wide={!canComment ? '' : undefined}>
  <section class="main">
    <header>
      <FileIcon kind={file.kind} name={file.name} size={32} />
      <div class="title">
        <h1>{file.name}</h1>
        <p>{formatSize(file.size)} · version {file.version} · updated {relativeTime(file.updatedAt)}</p>
      </div>
      <div class="actions">
        {#if canEdit}
          <SegmentedControl
            aria-label="Mode"
            value={editing ? 'edit' : 'read'}
            onValueChange={setMode}
            options={[
              { value: 'read', label: 'Read', icon: BookOpen },
              { value: 'edit', label: 'Edit', icon: Pencil },
            ]}
          />
        {/if}
        {#if editing}
          <Button variant="primary" icon={Save} loading={saving} disabled={!dirty} onclick={save}>Save</Button>
        {/if}
        {#if !isForm}<Button icon={Download} onclick={() => download([file])}>Download</Button>{/if}
      </div>
    </header>

    {#if isForm}
      <div class="form">
        <FormFill form={text ?? ''} state={file.state} onSubmit={submit} />
      </div>
    {:else if file.kind === 'markdown'}
      {#if editing}
        <div class="modebar">
          <SegmentedControl size="sm" aria-label="Editor layout" bind:value={layout} options={[{ value: 'source', label: 'Source' }, { value: 'split', label: 'Split' }]} />
          <span class="hint">Changes save as a new version.</span>
        </div>
        <div class="edit" data-layout={layout}>
          <CodeEditor bind:value={draft} language="markdown" label="Markdown source" onsave={save} />
          {#if layout === 'split'}<MarkdownViewer source={draft} gutter={false} />{/if}
        </div>
      {:else}
        <MarkdownViewer
          source={text ?? ''}
          gutter={canComment}
          bind:selection
          ranges={lineRanges}
          active={activeLines}
          {reveal}
          oncomment={canComment ? startComment : undefined}
        />
      {/if}
    {:else if file.kind === 'sheet'}
      <SheetViewer
        bind:value={() => source, (v) => editing && (draft = v)}
        editable={editing}
        bind:selection
        ranges={cellRanges}
        active={activeCells}
        {reveal}
        oncomment={canComment ? startComment : undefined}
      />
    {:else if file.kind === 'html'}
      {#if editing}
        <div class="modebar">
          <SegmentedControl size="sm" aria-label="Editor layout" bind:value={layout} options={[{ value: 'source', label: 'Source' }, { value: 'split', label: 'Split' }]} />
          <span class="hint">HTML is saved as-is. Scripts only run inside the sandbox.</span>
        </div>
        <div class="edit" data-layout={layout}>
          <CodeEditor bind:value={draft} language="html" label="HTML source" onsave={save} />
          {#if layout === 'split'}<HtmlViewer source={draft} title="Live preview of {file.name}" />{/if}
        </div>
      {:else}
        <HtmlViewer source={text ?? ''} title={file.name} />
      {/if}
    {:else if file.kind === 'excalidraw' || file.kind === 'drawio'}
      <DiagramViewer {file} pins={elementPins} onpin={() => reveal++} />
    {:else}
      <GenericViewer {file} />
    {/if}
  </section>

  {#if canComment}
    <div class="side">
      <GuestComments bind:this={panel} fileId={file.id} {share} canComment {resolved} bind:selection bind:activeId onactivate={() => reveal++} />
    </div>
  {/if}
</div>

<style>
  .file {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--width-panel);
    align-items: start;
    gap: var(--space-6);
  }
  .file[data-wide] {
    grid-template-columns: minmax(0, 1fr);
  }
  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }
  .title {
    flex: 1;
    min-width: 0;
  }
  h1 {
    margin: 0;
    overflow: hidden;
    font: var(--type-heading);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title p {
    margin: 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .form {
    width: 100%;
    max-width: var(--width-reading);
    margin-inline: auto;
  }
  .modebar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }
  .hint {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .edit {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
  }
  .edit[data-layout='split'] {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .edit > :global(*) {
    min-width: 0;
  }
  @media (max-width: 900px) {
    .file {
      grid-template-columns: minmax(0, 1fr);
    }
    .edit[data-layout='split'] {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
