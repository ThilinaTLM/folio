<!--
  A shared file. Uses the same viewers as the file window (lib/app/viewers): read-only by default, with a
  Read/Edit toggle (markdown, sheet, html) on edit links.
  Forms render with FormFill and submit to the store under the share id.
-->
<script lang="ts">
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
  import { Button, SegmentedControl } from '#lib/components/index.ts';
  import FileIcon from '#lib/components/FileIcon.svelte';
  import { store, type FileItem, type Share } from '#lib/mock/index.ts';

  let { file, share }: { file: FileItem; share: Share } = $props();

  const text = $derived(store.content(file.id));
  const isForm = $derived(file.kind === 'form');
  const canEdit = $derived(share.permission === 'edit' && (file.kind === 'markdown' || file.kind === 'sheet' || file.kind === 'html'));

  // ---- editing (edit links) ---------------------------------------------------------------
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
    store.setContent(file.id, draft);
    saving = false;
    toast('Saved');
  }

  // The same component is reused when moving between files of a folder share.
  $effect(() => {
    void file.id;
    editing = false;
  });

  function submit(answers: Answers) {
    store.submitResponse(file.id, answers as never, share.id);
  }
</script>

<section class="main">
  <header>
    <FileIcon kind={file.kind} name={file.name} size={32} />
    <div class="title">
      <h1>{file.name}</h1>
      <p>{formatSize(file.size)} · updated {relativeTime(file.updatedAt)}</p>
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
        <span class="hint">Save to keep your changes.</span>
      </div>
      <div class="edit" data-layout={layout}>
        <CodeEditor bind:value={draft} language="markdown" label="Markdown source" onsave={save} />
        {#if layout === 'split'}<MarkdownViewer source={draft} />{/if}
      </div>
    {:else}
      <MarkdownViewer source={text ?? ''} />
    {/if}
  {:else if file.kind === 'sheet'}
    <SheetViewer bind:value={() => source, (v) => editing && (draft = v)} editable={editing} />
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
    <DiagramViewer {file} />
  {:else}
    <GenericViewer {file} />
  {/if}
</section>

<style>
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
    .edit[data-layout='split'] {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
