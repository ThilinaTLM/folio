<!--
  The file page. One header and a comments panel for every kind; the viewer is chosen by kind
  (lib/app/viewers/*). Default is reading and commenting; `e` (or the Read/Edit toggle) switches to editing.
  Keys: c comment · ] [ next/previous thread · e edit · mod+s save · h history · shift+c comments panel.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import Bot from '@lucide/svelte/icons/bot';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Check from '@lucide/svelte/icons/check';
  import CircleDot from '@lucide/svelte/icons/circle-dot';
  import Download from '@lucide/svelte/icons/download';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import History from '@lucide/svelte/icons/history';
  import MessageSquare from '@lucide/svelte/icons/message-square';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Save from '@lucide/svelte/icons/save';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Copy from '@lucide/svelte/icons/copy';
  import CopyPlus from '@lucide/svelte/icons/copy-plus';
  import ArrowRightLeft from '@lucide/svelte/icons/arrow-right-left';
  import Terminal from '@lucide/svelte/icons/terminal';
  import MessagesSquare from '@lucide/svelte/icons/messages-square';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import FlaskConical from '@lucide/svelte/icons/flask-conical';
  import { Badge, Banner, Breadcrumbs, Button, ConfirmDialog, Dialog, FileIcon, Icon, IconButton, Menu, type MenuEntry, SegmentedControl, TextField, Tooltip } from '#lib/components/index.ts';
  import { copyPath, copyText, download, pullCommand, trashItems } from '#lib/app/actions.ts';
  import { formatSize, relativeTime } from '#lib/app/format.ts';
  import { defineShortcut } from '#lib/app/shortcuts.ts';
  import { registerActions } from '#lib/app/palette-actions.svelte.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { store, type FileItem } from '#lib/mock/index.ts';
  import { parseRange, resolveAnchor, type ResolvedAnchor, type Sel } from '#lib/app/viewers/anchors.ts';
  import { parseCsv } from '#lib/app/viewers/csv.ts';
  import { quote } from '#lib/app/viewers/inline.ts';
  import CodeEditor from '#lib/app/viewers/CodeEditor.svelte';
  import CommentsPanel from '#lib/app/viewers/CommentsPanel.svelte';
  import DiagramViewer from '#lib/app/viewers/DiagramViewer.svelte';
  import FormCard from '#lib/app/viewers/FormCard.svelte';
  import GenericViewer from '#lib/app/viewers/GenericViewer.svelte';
  import HistoryDrawer from '#lib/app/viewers/HistoryDrawer.svelte';
  import HtmlViewer from '#lib/app/viewers/HtmlViewer.svelte';
  import MarkdownViewer from '#lib/app/viewers/MarkdownViewer.svelte';
  import SheetViewer from '#lib/app/viewers/SheetViewer.svelte';

  let { file }: { file: FileItem } = $props();

  // ---- what the file is -------------------------------------------------------------------
  const text = $derived(store.content(file.id));
  const canEdit = $derived(file.kind === 'markdown' || file.kind === 'sheet' || file.kind === 'html');
  const commentable = $derived(file.kind !== 'form');
  const crumbs = $derived([
    ...store.ancestors(file).map((f) => ({ label: f.id === store.rootId ? 'My files' : f.name, href: store.hrefOf(f) })),
    { label: file.name },
  ]);

  // ---- editing: draft, save, conflict ------------------------------------------------------
  let editing = $state(false);
  let layout = $state('split');
  let draft = $state('');
  let baseText = $state('');
  let baseVersion = $state(0);
  let saving = $state(false);
  let justSaved = $state(false);
  let leaveAsk = $state(false);

  const dirty = $derived(editing && draft !== baseText);
  const conflict = $derived(editing && dirty && file.version > baseVersion);
  const source = $derived(editing ? draft : (text ?? ''));

  function begin() {
    baseText = text ?? '';
    draft = baseText;
    baseVersion = file.version;
    editing = true;
  }
  function toggleEdit() {
    if (!canEdit) return;
    if (!editing) return begin();
    if (dirty) leaveAsk = true;
    else editing = false;
  }
  function discard() {
    leaveAsk = false;
    editing = false;
  }
  async function save() {
    if (!editing || !dirty || saving) return;
    saving = true;
    await new Promise((r) => setTimeout(r, 400)); // the mock has no network; this shows the state
    store.setContent(file.id, draft, 'Edited in the web UI');
    baseText = draft;
    baseVersion = file.version;
    saving = false;
    justSaved = true;
    setTimeout(() => (justSaved = false), 2500);
    toast(`Saved as v${file.version}`);
  }
  function reload() {
    baseText = text ?? '';
    draft = baseText;
    baseVersion = file.version;
    toast(`Reloaded v${file.version}`);
  }
  async function overwrite() {
    baseVersion = file.version; // our draft now claims to build on the latest
    await save();
  }
  // Someone else saved while we were editing with no unsaved changes: follow along quietly.
  $effect(() => {
    const v = file.version;
    untrack(() => {
      if (editing && !dirty && v > baseVersion) {
        baseText = text ?? '';
        draft = baseText;
        baseVersion = v;
      }
    });
  });

  /** Demo: another writer saves a new version while you edit. */
  function simulateConflict() {
    const t = text ?? '';
    const next =
      file.kind === 'sheet'
        ? t.trimEnd() + '\n' + (t.trimEnd().split('\n').at(-1) ?? '') + '\n'
        : file.kind === 'html'
          ? t.replace('</body>', '<p>Refreshed by claude-agent.</p></body>')
          : t.trimEnd() + '\n\n> Numbers refreshed by claude-agent.\n';
    store.externalWrite(file.id, next, 'u_claude', 'Refresh numbers');
  }

  const saveState = $derived(
    saving
      ? { tone: 'info', label: 'Saving…' }
      : conflict
        ? { tone: 'danger', label: 'Conflict' }
        : dirty
          ? { tone: 'warning', label: 'Unsaved changes' }
          : justSaved
            ? { tone: 'success', label: 'Saved' }
            : editing
              ? { tone: 'neutral', label: 'No changes' }
              : { tone: 'success', label: 'Saved' },
  );

  // ---- comments: selection, threads, anchors -----------------------------------------------
  let selection = $state<Sel | null>(null);
  let activeId = $state<string | null>(null);
  let reveal = $state(0);
  let panelOpen = $state(true);
  let panel = $state<CommentsPanel>();

  const threads = $derived(store.threads(file.id));
  const sheetSize = $derived.by(() => {
    if (file.kind !== 'sheet' || text === undefined) return undefined;
    const g = parseCsv(text);
    return { rows: g.length, cols: Math.max(1, ...g.map((r) => r.length)) };
  });
  const resolved = $derived(new Map<string, ResolvedAnchor>(threads.map((t) => [t.root.id, resolveAnchor(t.root, text, file.version, sheetSize)])));
  const openThreads = $derived(threads.filter((t) => !t.root.resolvedAt));
  const lineRanges = $derived(
    openThreads.flatMap((t) => {
      const a = resolved.get(t.root.id)?.anchor;
      return a?.type === 'lines' ? [{ start: a.start, end: a.end }] : [];
    }),
  );
  const cellRanges = $derived(
    openThreads.flatMap((t) => {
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

  const reveal1 = () => reveal++;

  async function startComment() {
    if (!commentable) return;
    panelOpen = true;
    await tick();
    panel?.focusComposer();
  }
  async function step(dir: 1 | -1) {
    if (!panelOpen) {
      panelOpen = true;
      await tick();
    }
    panel?.step(dir);
  }

  // Reset per-file state when navigating between files (this component is reused).
  $effect(() => {
    void file.id;
    untrack(() => {
      editing = false;
      selection = null;
      activeId = null;
      historyOpen = false;
    });
  });

  // ---- history, menus, dialogs -------------------------------------------------------------
  let historyOpen = $state(false);
  let renameOpen = $state(false);
  let newName = $state('');
  let trashAsk = $state(false);

  const menu = $derived<MenuEntry[]>([
    { value: 'rename', label: 'Rename…', icon: Pencil, shortcut: 'f2' },
    { value: 'move', label: 'Move to…', icon: ArrowRightLeft },
    { value: 'copy', label: 'Copy to…', icon: CopyPlus },
    { type: 'separator' },
    { value: 'copy-path', label: 'Copy path', icon: Copy },
    { value: 'copy-pull', label: 'Copy folio pull command', icon: Terminal },
    { value: 'copy-comments', label: 'Copy folio comments command', icon: MessagesSquare },
    { type: 'separator' },
    { value: 'trash', label: 'Move to trash', icon: Trash2, danger: true },
    ...(canEdit
      ? ([{ type: 'separator' }, { value: 'conflict', label: 'Demo: another writer saves', icon: FlaskConical, disabled: !editing }] as MenuEntry[])
      : []),
  ]);

  function onMenu(v: string) {
    switch (v) {
      case 'rename':
        newName = file.name;
        renameOpen = true;
        return;
      case 'move': return ui.moveItems([file]);
      case 'copy': return ui.moveItems([file], true);
      case 'copy-path': return void copyPath(file);
      case 'copy-pull': return void copyText(pullCommand(file), 'command');
      case 'copy-comments': return void copyText(`folio comments ${quote(store.pathOf(file))} --unresolved --json`, 'command');
      case 'trash': return void (trashAsk = true);
      case 'conflict': return simulateConflict();
    }
  }
  function doRename() {
    const res = store.rename(file, newName.trim());
    if (!res.ok) return void toast.error(res.error);
    renameOpen = false;
    toast('Renamed');
    goto(store.hrefOf(file), { replaceState: true });
  }
  function doTrash() {
    const parent = store.folder(file.folderId);
    trashItems([file]);
    goto(parent ? store.hrefOf(parent) : '/files');
  }

  onMount(() =>
    registerActions(() => [
      { id: 'file:edit', label: editing ? 'Stop editing' : 'Edit this file', icon: Pencil, shortcut: 'e', run: toggleEdit, when: () => canEdit },
      { id: 'file:history', label: 'Open history', icon: History, shortcut: 'h', run: () => (historyOpen = true) },
      { id: 'file:share', label: 'Share this file…', icon: Share2, run: () => ui.shareItem(file) },
      { id: 'file:pull', label: 'Copy folio pull command', icon: Terminal, run: () => void copyText(pullCommand(file), 'command') },
      { id: 'file:comments', label: 'Copy folio comments command', icon: MessagesSquare, run: () => void copyText(`folio comments ${quote(store.pathOf(file))} --unresolved --json`, 'command') },
      { id: 'file:path', label: 'Copy path', icon: Copy, run: () => void copyPath(file) },
    ]),
  );

  onMount(() =>
    [
      defineShortcut({ keys: 'c', description: 'Comment on the selection', group: 'File', run: (e) => (e.preventDefault(), startComment()), when: () => commentable }),
      defineShortcut({ keys: ']', description: 'Next comment thread', group: 'File', run: () => step(1), when: () => commentable }),
      defineShortcut({ keys: '[', description: 'Previous comment thread', group: 'File', run: () => step(-1), when: () => commentable }),
      defineShortcut({ keys: 'e', description: 'Toggle edit mode', group: 'File', run: toggleEdit, when: () => canEdit }),
      defineShortcut({ keys: 'mod+s', description: 'Save a new version', group: 'File', run: (e) => (e.preventDefault(), save()), when: () => editing, allowInInput: true }),
      defineShortcut({ keys: 'h', description: 'Version history', group: 'File', run: () => (historyOpen = true) }),
      defineShortcut({ keys: 'shift+c', description: 'Show or hide comments', group: 'File', run: () => (panelOpen = !panelOpen), when: () => commentable }),
      defineShortcut({ keys: 'escape', description: 'Clear the selection', group: 'File', run: () => ((selection = null), (activeId = null)), when: () => !!selection || !!activeId }),
    ].reduce((all, off) => () => (all(), off()), () => {}),
  );
</script>

<svelte:head><title>{file.name}{dirty ? ' •' : ''} · folio</title></svelte:head>

<div class="file">
  <Breadcrumbs items={crumbs} />

  <header>
    <FileIcon kind={file.kind} name={file.name} size={32} />
    <div class="title">
      <h1>{file.name}</h1>
      <div class="meta">
        <Badge tone="accent">v{file.version}</Badge>
        <span class="state" data-tone={saveState.tone} aria-live="polite"><Icon icon={saveState.tone === 'success' ? Check : CircleDot} size="sm" />{saveState.label}</span>
        <span>{formatSize(file.size)}</span>
        <span class="by">
          Updated {relativeTime(file.updatedAt)} by
          {store.actorName(file.updatedBy)}
          {#if store.isAgent(file.updatedBy)}<Icon icon={Bot} size="sm" label="Agent" />{/if}
        </span>
      </div>
    </div>

    <div class="actions">
      {#if canEdit}
        <SegmentedControl
          aria-label="Mode"
          value={editing ? 'edit' : 'read'}
          onValueChange={(v) => v && (v === 'edit') !== editing && toggleEdit()}
          options={[
            { value: 'read', label: 'Read', icon: BookOpen },
            { value: 'edit', label: 'Edit', icon: Pencil },
          ]}
        />
      {/if}
      {#if editing}
        <Button variant="primary" icon={Save} loading={saving} disabled={!dirty || conflict} onclick={save}>Save</Button>
      {/if}
      {#if commentable}
        <Button icon={MessageSquare} aria-pressed={panelOpen} onclick={() => (panelOpen = !panelOpen)}>
          Comments <Badge count>{openThreads.length}</Badge>
        </Button>
      {/if}
      <Tooltip text="History" shortcut="h">
        {#snippet child(props)}
          <IconButton {...props} variant="secondary" icon={History} label="History" onclick={() => (historyOpen = true)} />
        {/snippet}
      </Tooltip>
      <Tooltip text="Download">
        {#snippet child(props)}
          <IconButton {...props} variant="secondary" icon={Download} label="Download" onclick={() => download([file])} />
        {/snippet}
      </Tooltip>
      <Button variant={editing ? 'secondary' : 'primary'} icon={Share2} onclick={() => ui.shareItem(file)}>Share</Button>
      <Menu iconOnly icon={Ellipsis} aria-label="More actions" align="end" items={menu} onAction={onMenu} />
    </div>
  </header>

  {#if conflict}
    <Banner tone="warning" title="v{file.version} was saved by {store.actorName(file.updatedBy)} while you were editing">
      Your changes are based on v{baseVersion}. Reload to take their version (your edits are dropped), or overwrite to save yours as v{file.version + 1}.
      {#snippet action()}
        <Button size="sm" onclick={reload}>Reload</Button>
        <Button size="sm" variant="primary" onclick={overwrite}>Overwrite</Button>
      {/snippet}
    </Banner>
  {/if}

  <div class="work" data-panel={panelOpen && commentable ? '' : undefined}>
    <div class="viewer">
      {#if file.kind === 'markdown'}
        {#if editing}
          <div class="modebar">
            <SegmentedControl size="sm" aria-label="Editor layout" bind:value={layout} options={[{ value: 'source', label: 'Source' }, { value: 'split', label: 'Split' }]} />
            <span class="hint">Changes save as a new version.</span>
          </div>
          <div class="edit" data-layout={layout}>
            <CodeEditor bind:value={draft} language="markdown" label="Markdown source" onsave={save} />
            {#if layout === 'split'}
              <div class="preview"><MarkdownViewer source={draft} gutter={false} /></div>
            {/if}
          </div>
        {:else}
          <MarkdownViewer source={text ?? ''} bind:selection ranges={lineRanges} active={activeLines} {reveal} oncomment={startComment} />
        {/if}
      {:else if file.kind === 'sheet'}
        <SheetViewer
          bind:value={() => source, (v) => editing && (draft = v)}
          editable={editing}
          bind:selection
          ranges={cellRanges}
          active={activeCells}
          {reveal}
          oncomment={startComment}
        />
      {:else if file.kind === 'html'}
        {#if editing}
          <div class="modebar">
            <SegmentedControl size="sm" aria-label="Editor layout" bind:value={layout} options={[{ value: 'source', label: 'Source' }, { value: 'split', label: 'Split' }]} />
            <span class="hint">HTML is saved as-is. Scripts only run inside the sandbox.</span>
          </div>
          <div class="edit" data-layout={layout}>
            <CodeEditor bind:value={draft} language="html" label="HTML source" onsave={save} />
            {#if layout === 'split'}
              <div class="preview"><HtmlViewer source={draft} title="Live preview of {file.name}" /></div>
            {/if}
          </div>
        {:else}
          <HtmlViewer source={text ?? ''} title={file.name} />
        {/if}
      {:else if file.kind === 'excalidraw' || file.kind === 'drawio'}
        <DiagramViewer {file} pins={elementPins} onpin={reveal1} />
      {:else if file.kind === 'form'}
        <FormCard {file} source={text ?? ''} />
      {:else}
        <GenericViewer {file} />
      {/if}
    </div>

    {#if panelOpen && commentable}
      <div class="side">
        <CommentsPanel bind:this={panel} {file} {resolved} bind:selection bind:activeId onactivate={reveal1} onclose={() => (panelOpen = false)} />
      </div>
    {/if}
  </div>
</div>

<HistoryDrawer {file} bind:open={historyOpen} />

<ConfirmDialog
  bind:open={leaveAsk}
  title="Discard your changes?"
  description="You have unsaved edits to {file.name}. Leaving edit mode drops them."
  confirmLabel="Discard changes"
  cancelLabel="Keep editing"
  tone="danger"
  onconfirm={discard}
/>
<ConfirmDialog
  bind:open={trashAsk}
  title="Move “{file.name}” to trash?"
  description="You can restore it from the trash. Its comments and history stay with it."
  confirmLabel="Move to trash"
  tone="danger"
  onconfirm={doTrash}
/>
<Dialog bind:open={renameOpen} title="Rename file" size="sm">
  <form id="rename-file" onsubmit={(e) => (e.preventDefault(), doRename())}>
    <TextField label="Name" bind:value={newName} />
  </form>
  {#snippet footer()}
    <Button onclick={() => (renameOpen = false)}>Cancel</Button>
    <Button variant="primary" type="submit" form="rename-file" disabled={!newName.trim() || newName === file.name}>Rename</Button>
  {/snippet}
</Dialog>

<style>
  .file {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    height: 100%; /* fills the main area: the viewer and the comments scroll on their own */
    min-height: 0;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--space-4);
  }
  .title {
    flex: 1 1 var(--width-panel); /* lets actions wrap under the title on narrow screens */
    min-width: 0;
  }
  h1 {
    margin: 0;
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
    overflow-wrap: anywhere;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    align-items: center;
    margin-top: var(--space-1);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .by,
  .state {
    display: inline-flex;
    gap: var(--space-1);
    align-items: center;
  }
  .state[data-tone='success'] {
    color: var(--color-success);
  }
  .state[data-tone='warning'] {
    color: var(--color-warning);
  }
  .state[data-tone='danger'] {
    color: var(--color-danger);
  }
  .state[data-tone='info'] {
    color: var(--color-info);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .work {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: var(--space-4);
    flex: 1;
    min-height: 0;
  }
  .work[data-panel] {
    grid-template-columns: minmax(0, 1fr) var(--width-panel);
  }
  .viewer {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    min-height: 0;
    overflow: auto;
    padding-bottom: var(--space-1); /* room for card shadows at the scroll edge */
  }
  .side {
    min-height: 0;
  }
  @media (max-width: 1200px) {
    .file {
      height: auto;
    }
    .work,
    .work[data-panel] {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: none;
    }
    .viewer {
      overflow: visible;
    }
    .side {
      height: 36rem; /* stacked under the viewer */
    }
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
    flex: 1;
    min-height: 0;
  }
  .edit[data-layout='split'] {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .preview {
    min-width: 0;
    overflow: auto;
  }
  @media (max-width: 1200px) {
    .edit[data-layout='split'] {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: repeat(2, 70dvh);
      flex: none;
    }
  }
</style>
