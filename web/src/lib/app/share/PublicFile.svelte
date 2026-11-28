<!--
  A shared file. Uses the same viewers as the file window (lib/app/viewers): read-only by default, with a
  Read/Edit toggle (markdown, sheet, html) on edit links.
-->
<script lang="ts">
  import { BookOpen, Download, Pencil, Save } from '#lib/icons/index.ts';
  import { toast } from '@ui-sdk/svelte/toast';
  import { saveBlob } from '#lib/app/actions.ts';
  import { formatSize, relativeTime } from '#lib/app/format.ts';
  import DrawioEditor from '#lib/app/viewers/DrawioEditor.svelte';
  import ExcalidrawEditor from '#lib/app/viewers/ExcalidrawEditor.svelte';
  import GenericViewer from '#lib/app/viewers/GenericViewer.svelte';
  import HtmlEditor from '#lib/app/viewers/HtmlEditor.svelte';
  import HtmlViewer from '#lib/app/viewers/HtmlViewer.svelte';
  import MarkdownEditor from '#lib/app/viewers/MarkdownEditor.svelte';
  import MarkdownViewer from '#lib/app/viewers/MarkdownViewer.svelte';
  import SheetViewer from '#lib/app/viewers/SheetViewer.svelte';
  import { Button, SegmentedControl } from '#lib/components/index.ts';
  import FileIcon from '#lib/components/FileIcon.svelte';
  import type { FileItem } from '#lib/store/index.ts';
  import { loadBlob } from '#lib/store/content.ts';
  import ContentState from '#lib/app/ContentState.svelte';
  import { useRawUrl, useText } from '#lib/store/content.svelte.ts';
  import type { PublicModel } from '#lib/store/public.svelte.ts';
  import { BUNDLE_CONTENT_TYPE } from '@folio/shared';

  let { file, model }: { file: FileItem; model: PublicModel } = $props();

  const bundle = $derived(file.contentType === BUNDLE_CONTENT_TYPE);
  const content = useText(
    () => (file.kind === 'file' || bundle ? undefined : file),
    (id) => model.source(id),
    async () => {},
  );
  const raw = useRawUrl(
    () => file,
    (id) => model.rawUrl(id),
    () => file.kind === 'html' || file.kind === 'file',
  );
  const text = $derived(content.text);
  /** Only edit links edit, and only once the content is here (a save can never replace a file with an empty draft). */
  const waiting = $derived(
    !bundle &&
      ['markdown', 'sheet', 'excalidraw', 'drawio'].includes(file.kind) &&
      text === undefined,
  );
  const canEdit = $derived(model.editable && file.kind !== 'file' && !bundle && text !== undefined);

  async function download() {
    try {
      saveBlob(await loadBlob(model.source(file.id), file.id, file.hash), file.name);
    } catch (e) {
      toast.error(`Could not download “${file.name}”`, {
        description: e instanceof Error ? e.message : undefined,
      });
    }
  }

  // ---- editing (edit links) ---------------------------------------------------------------
  let editing = $state(false);
  let draft = $state('');
  let saving = $state(false);
  const dirty = $derived(editing && draft !== (text ?? ''));
  const source = $derived(editing ? draft : (text ?? ''));

  function setMode(v: string | null) {
    if (!v || (v === 'edit') === editing) return;
    if (v === 'edit') draft = text ?? '';
    editing = v === 'edit';
  }
  /** A failed save keeps the editor as it is: the text stays and "Retry" saves again. */
  let saveError = $state('');
  async function save() {
    if (!dirty || saving) return;
    saving = true;
    saveError = '';
    try {
      await model.saveContent(file, draft);
      toast('Saved');
    } catch (e) {
      saveError = e instanceof Error ? e.message : 'Could not save';
    } finally {
      saving = false;
    }
  }

  // The same component is reused when moving between files of a folder share.
  $effect(() => {
    void file.id;
    editing = false;
  });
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
        <Button variant="primary" icon={Save} loading={saving} disabled={!dirty} onclick={save}
          >{saveError ? 'Save failed, retry' : 'Save'}</Button
        >
      {/if}
      <Button icon={Download} onclick={download}>Download</Button>
    </div>
  </header>

  {#if waiting}
    <ContentState name={file.name} error={content.error} onretry={content.reload} />
  {:else if file.kind === 'markdown'}
    {#if editing}
      <MarkdownEditor bind:value={draft} onsave={save} />
    {:else}
      <MarkdownViewer source={text ?? ''} />
    {/if}
  {:else if file.kind === 'sheet'}
    <SheetViewer bind:value={() => source, (v) => editing && (draft = v)} editable={editing} />
  {:else if file.kind === 'html'}
    {#if editing}
      <HtmlEditor bind:value={draft} title="Live preview of {file.name}" onsave={save} />
    {:else}
      <HtmlViewer src={raw.url} title={file.name} />
    {/if}
  {:else if file.kind === 'excalidraw'}
    {#key file.id}
      <ExcalidrawEditor bind:value={() => source, (v) => editing && (draft = v)} {editing} />
    {/key}
  {:else if file.kind === 'drawio'}
    {#key file.id}
      <DrawioEditor
        bind:value={() => source, (v) => editing && (draft = v)}
        {editing}
        onsave={save}
      />
    {/key}
  {:else}
    <GenericViewer
      name={file.name}
      size={file.size}
      contentType={file.contentType}
      url={raw.url}
      onerror={raw.refresh}
      ondownload={download}
    />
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
</style>
