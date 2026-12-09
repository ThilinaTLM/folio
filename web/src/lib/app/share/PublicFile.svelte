<!--
  A shared file. Uses the same viewers as the file window (lib/app/viewers): read-only by default, with a
  Read/Edit toggle (sheet, html) on edit links; Markdown has Read / Live / Source as in the window, and ticking a
  task box in Read is a light edit that starts a draft. One bar (PublicBar) carries the file's name (after the
  breadcrumbs, in a folder share) and the same icon tools as the window's: the mode tray, the viewers' own tools
  (device sizes, row/column actions), layout, save, download. The viewer fills the rest of the page; Markdown in
  Read is a centred document that scrolls under the bar, at the reader's width (doc-width.svelte.ts).
-->
<script lang="ts">
  import {
    Check,
    ChevronLeft,
    ChevronRight,
    Code,
    Download,
    Eye,
    Loader,
    Pencil,
    Save,
    Width,
  } from '#lib/icons/index.ts';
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
  import Tool from '#lib/canvas/Tool.svelte';
  import { provideHeader } from '#lib/app/viewers/header.svelte.ts';
  import LayoutTray from '#lib/app/viewers/LayoutTray.svelte';
  import Tray from '#lib/app/viewers/Tray.svelte';
  import FileIcon from '#lib/components/FileIcon.svelte';
  import { Breadcrumbs, Icon } from '#lib/components/index.ts';
  import type { FileItem, Folder } from '#lib/store/index.ts';
  import { loadBlob } from '#lib/store/content.ts';
  import { resolveAssetPath } from '#lib/app/viewers/markdown-assets.ts';
  import ContentState from '#lib/app/ContentState.svelte';
  import { useRawUrl, useText } from '#lib/store/content.svelte.ts';
  import type { PublicInfo, PublicModel } from '#lib/store/public.svelte.ts';
  import { BUNDLE_CONTENT_TYPE } from '@folio/shared';
  import PublicBar from './PublicBar.svelte';
  import { shareCrumbs } from './share.ts';
  import { docWidth, docWidths } from './doc-width.svelte.ts';
  import type { MenuEntry } from '#lib/components/index.ts';

  let {
    file,
    model,
    share,
    root,
    token,
    trail = [],
  }: {
    file: FileItem;
    model: PublicModel;
    share: PublicInfo;
    /** The shared folder, when the file is opened inside a folder share: the bar shows the way back. */
    root?: Folder;
    token: string;
    /** Folders below `root` down to the file's folder. */
    trail?: Folder[];
  } = $props();

  const crumbs = $derived(root ? shareCrumbs(token, root, trail) : []);
  const parent = $derived(crumbs.at(-1));

  const hdr = provideHeader();
  let layout = $state<'split' | 'source'>('split');
  const sourceKind = $derived(file.kind === 'html');
  const isMarkdown = $derived(file.kind === 'markdown');
  /** Markdown: which editor the edit modes use, and whether a draft is being shown through Read. */
  let mdLayout = $state<'live' | 'source'>('live');
  let viewing = $state(false);

  const bundle = $derived(file.contentType === BUNDLE_CONTENT_TYPE);
  const content = useText(
    () => (file.kind === 'file' || bundle ? undefined : file),
    (id) => model.source(id),
    async () => {},
  );
  const raw = useRawUrl(
    () => file,
    (id, fresh) => model.rawUrl(id, fresh),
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
  /** The editor is on screen (not Read, and not a draft shown through Read). */
  const editorOn = $derived(editing && !viewing);

  function setMode(v: 'read' | 'edit') {
    if ((v === 'edit') === editing) return;
    if (v === 'edit') draft = text ?? '';
    editing = v === 'edit';
  }
  function setMarkdown(m: 'read' | 'live' | 'source') {
    if (m === 'read') {
      viewing = true;
      if (!dirty) editing = false;
      return;
    }
    if (!editing) draft = text ?? '';
    editing = true;
    viewing = false;
    mdLayout = m;
  }
  /** Ticking a task box in Read: a light edit that starts (or continues) a draft without opening the editor. */
  function tick(next: string) {
    if (!canEdit) return;
    if (!editing) {
      draft = text ?? '';
      editing = true;
      viewing = true;
    }
    draft = next;
  }
  $effect(() => {
    if (viewing && editing && !dirty) editing = false;
  });
  /** A relative image path of the document, resolved in the shared tree. */
  const assets = new Map<string, Promise<{ url: string; expiresAt: number } | undefined>>();
  async function resolveAsset(src: string): Promise<string | undefined> {
    const path = resolveAssetPath(model.pathOf(model.folder(file.folderId) ?? model.root), src);
    if (!path) return undefined;
    const known = await assets.get(path);
    if (known && known.expiresAt - 30_000 > Date.now()) return known.url;
    const item = model.resolve(path);
    const minted =
      item?.type === 'file'
        ? model.rawUrl(item.id).catch(() => undefined)
        : Promise.resolve(undefined);
    assets.set(path, minted);
    return (await minted)?.url;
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

  /** Markdown in Read (and the loading state) is a padded document; every other viewer fills the page edge to edge. */
  const doc = $derived(waiting || (isMarkdown && !editorOn));
  const widthLabel = $derived(docWidths.find((w) => w.value === docWidth.current)?.label ?? '');
  const widthMenu = $derived<MenuEntry[]>([
    { type: 'label', label: 'Page width' },
    ...docWidths.map((w) => ({
      value: w.value,
      label: w.label,
      icon: w.value === docWidth.current ? Check : undefined,
    })),
  ]);

  // The same component is reused when moving between files of a folder share.
  $effect(() => {
    void file.id;
    editing = false;
    viewing = false;
  });
</script>

<PublicBar {share} few={!canEdit && !hdr.entries.length}>
  {#snippet title()}
    <div class="title">
      {#if parent}
        <a
          class="up"
          href={parent.href}
          title="Back to {parent.label}"
          aria-label="Back to {parent.label}"><Icon icon={ChevronLeft} size="sm" /></a
        >
        <span class="crumbs"
          ><Breadcrumbs items={crumbs} current={false} label="Location in this share" /></span
        >
        <span class="chev" aria-hidden="true"><Icon icon={ChevronRight} size="sm" /></span>
      {/if}
      <FileIcon kind={file.kind} name={file.name} size={20} />
      <h1 title={file.name}>{file.name}</h1>
      <span class="meta">{formatSize(file.size)} · updated {relativeTime(file.updatedAt)}</span>
    </div>
  {/snippet}
  {#snippet tools()}
    {#if canEdit && isMarkdown}
      <Tray label="Mode">
        <Tool
          icon={Eye}
          label="Read"
          pressed={!editorOn}
          onclick={() => setMarkdown('read')}
          side="bottom"
        />
        <Tool
          icon={Pencil}
          label="Live"
          hint="Edit with the formatting shown in place"
          pressed={editorOn && mdLayout === 'live'}
          onclick={() => setMarkdown('live')}
          side="bottom"
        />
        <Tool
          icon={Code}
          label="Source"
          hint="Plain Markdown, saved exactly as typed"
          pressed={editorOn && mdLayout === 'source'}
          onclick={() => setMarkdown('source')}
          side="bottom"
        />
      </Tray>
    {:else if canEdit}
      <Tray label="Mode">
        <Tool
          icon={Eye}
          label="Read"
          pressed={!editing}
          onclick={() => setMode('read')}
          side="bottom"
        />
        <Tool
          icon={Pencil}
          label="Edit"
          pressed={editing}
          onclick={() => setMode('edit')}
          side="bottom"
        />
      </Tray>
    {/if}
    {#if editing && sourceKind}
      <LayoutTray
        bind:layout
        size="md"
        hint={file.kind === 'html' ? 'HTML is saved as-is' : undefined}
      />
    {/if}
    {#each hdr.entries as entry (entry)}{@render entry.tools('md', 'bottom')}{/each}
    {#if editing}
      <Tool
        icon={saving ? Loader : Save}
        label={saveError ? 'Save failed, try again' : saving ? 'Saving…' : 'Save'}
        hint={saveError || (dirty ? 'Unsaved changes' : 'Nothing to save')}
        badge={dirty || !!saveError}
        disabled={!dirty || saving}
        onclick={save}
        side="bottom"
      />
    {/if}
    {#if isMarkdown && doc && !waiting}
      <Tool
        icon={Width}
        label="Page width: {widthLabel}"
        hint="Narrow, medium, wide or full"
        side="bottom"
        menu={widthMenu}
        onAction={(v) => docWidth.set(v)}
        menuAlign="end"
      />
    {/if}
    <Tool icon={Download} label="Download" onclick={download} side="bottom" />
  {/snippet}
</PublicBar>

<main class="body" data-bare data-doc={doc || undefined}>
  {#if waiting}
    <ContentState name={file.name} error={content.error} onretry={content.reload} />
  {:else if file.kind === 'markdown'}
    {#if editorOn}
      {#key file.id}
        <MarkdownEditor bind:value={draft} bind:layout={mdLayout} {resolveAsset} onsave={save} />
      {/key}
    {:else}
      <MarkdownViewer
        {source}
        {resolveAsset}
        measure={docWidth.current}
        onedit={canEdit ? tick : undefined}
      />
    {/if}
  {:else if file.kind === 'sheet'}
    <SheetViewer
      bind:value={() => source, (v) => editing && (draft = v)}
      editable={editing}
      delimiter={/\.tsv$/i.test(file.name) ? '\t' : undefined}
    />
  {:else if file.kind === 'html'}
    {#if editing}
      <HtmlEditor
        bind:value={draft}
        bind:layout
        bar={false}
        title="Live preview of {file.name}"
        onsave={save}
      />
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
      load={() => loadBlob(model.source(file.id), file.id, file.hash)}
    />
  {/if}
</main>

<style>
  /* A viewer fills the page under the bar; a document grows with its content and the page scrolls (under the bar). */
  .body {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  .body[data-doc] {
    flex: 1 0 auto;
    overflow: visible;
    padding: var(--space-6) var(--space-6) var(--space-12);
  }
  /* A viewer that fills its host (sheet, PDF, image, HTML, drawings, media, editors) takes the whole page body. */
  .body :global([data-fill-window]) {
    height: 100%;
  }
  .title {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    padding-inline: var(--space-1) var(--space-2);
  }
  .crumbs {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
  }
  .crumbs :global(ol) {
    flex-wrap: nowrap;
    margin: 0;
    white-space: nowrap;
  }
  .chev {
    display: inline-flex;
    color: var(--color-fg-subtle);
  }
  .up {
    display: none;
    flex: none;
    place-items: center;
    width: var(--control-sm);
    height: var(--control-sm);
    border-radius: var(--radius-sm);
    color: var(--color-fg-muted);
  }
  .up:hover {
    background: var(--color-surface-hover);
    color: var(--color-fg);
  }
  .up:focus-visible {
    outline: 2px solid var(--color-focus); /* focus ring */
    outline-offset: 2px;
  }
  h1 {
    flex: 0 1 auto;
    min-width: 4rem;
    margin: 0;
    overflow: hidden;
    font: var(--type-label);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    flex: none;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    white-space: nowrap;
  }
  @media (max-width: 900px) {
    .body[data-doc] {
      padding: var(--space-4) var(--space-4) var(--space-8);
    }
    .meta {
      display: none;
    }
  }
  /* Phones: the breadcrumbs give way to one "back to the folder" button. */
  @media (max-width: 600px) {
    .crumbs,
    .chev,
    .title > :global(svg) {
      display: none;
    }
    .up {
      display: inline-grid;
    }
  }
</style>
