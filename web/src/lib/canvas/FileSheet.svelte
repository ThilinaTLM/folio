<!--
  A file, popped up over its folder's graph (Sheet). The viewer is chosen by kind (lib/app/viewers);
  comments are the sheet's side column; the dock (bottom centre) and the version (bottom left) are islands.
  Header: trail · icon · name · previous/next file · full viewport · close.
  Keys: e edit · mod+s save · c comment · ] [ threads · h history · shift+c comments · j k next/previous file ·
  f full viewport · esc close.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import Check from '@lucide/svelte/icons/check';
  import CircleDot from '@lucide/svelte/icons/circle-dot';
  import Download from '@lucide/svelte/icons/download';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import History from '@lucide/svelte/icons/history';
    import MessageSquare from '@lucide/svelte/icons/message-square';
  import MessageSquarePlus from '@lucide/svelte/icons/message-square-plus';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Save from '@lucide/svelte/icons/save';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Terminal from '@lucide/svelte/icons/terminal';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { Button, ConfirmDialog, Dialog, FileIcon, TextField, type MenuEntry } from '#lib/components/index.ts';
  import { copyText, download, itemMenu, pullCommand, runItemAction, trashItems } from '#lib/app/actions.ts';
  import { formatSize, relativeTime } from '#lib/app/format.ts';
  import { registerActions } from '#lib/app/palette-actions.svelte.ts';
  import { defineShortcuts } from '#lib/app/shortcuts.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { parseRange, resolveAnchor, type ResolvedAnchor, type Sel } from '#lib/app/viewers/anchors.ts';
  import CodeEditor from '#lib/app/viewers/CodeEditor.svelte';
  import CommentsPanel from '#lib/app/viewers/CommentsPanel.svelte';
  import { parseCsv } from '#lib/app/viewers/csv.ts';
  import DiagramViewer from '#lib/app/viewers/DiagramViewer.svelte';
  import FormCard from '#lib/app/viewers/FormCard.svelte';
  import GenericViewer from '#lib/app/viewers/GenericViewer.svelte';
  import HistoryDrawer from '#lib/app/viewers/HistoryDrawer.svelte';
  import HtmlViewer from '#lib/app/viewers/HtmlViewer.svelte';
  import MarkdownViewer from '#lib/app/viewers/MarkdownViewer.svelte';
  import SheetViewer from '#lib/app/viewers/SheetViewer.svelte';
  import { store, type FileItem } from '#lib/mock/index.ts';
  import Island from './Island.svelte';
  import Pod from './Pod.svelte';
  import Sheet, { useWindow } from './Sheet.svelte';
  import { wm } from './wm.svelte.ts';
  import type { ShortcutDef } from '#lib/app/shortcuts.ts';
  import Tool from './Tool.svelte';
  import Trail from './Trail.svelte';

  /** `edit` starts in edit mode (a new document). */
  let { file, edit = false }: { file: FileItem; edit?: boolean } = $props();

  const win = useWindow();
  const id = win?.id ?? '';
  const focused = () => win?.focused ?? true;
  const maximized = () => win?.maximized ?? false;

  const text = $derived(store.content(file.id));
  const canEdit = $derived(file.kind === 'markdown' || file.kind === 'sheet' || file.kind === 'html');
  const commentable = $derived(file.kind !== 'form');
  const parent = $derived(store.folder(file.folderId) ?? store.root);
  /** Files of the same folder, in its order, for previous / next. */
  const siblings = $derived.by(() => {
    const l = store.list(parent.id);
    return [...l.pinned, ...l.files].filter((i) => i.type === 'file');
  });
  const at = $derived(siblings.findIndex((f) => f.id === file.id));
  const step = (i: number) => {
    const f = siblings[i];
    return f ? { label: f.name, go: () => wm.retarget(id, store.hrefOf(f)) } : undefined;
  };

  // ---- editing ----------------------------------------------------------------------------------
  let editing = $state(false);
  let draft = $state('');
  let baseText = $state('');
  let saving = $state(false);
  let leaveAsk = $state(false);
  const dirty = $derived(editing && draft !== baseText);
  /** Wide kinds use the whole canvas; documents keep a reading measure. */
  const wide = $derived(editing || file.kind === 'sheet' || file.kind === 'excalidraw' || file.kind === 'drawio' || file.kind === 'html');

  function begin() {
    baseText = text ?? '';
    draft = baseText;
    editing = true;
  }
  function toggleEdit() {
    if (!canEdit) return;
    if (!editing) return begin();
    if (dirty) leaveAsk = true;
    else editing = false;
  }
  async function save() {
    if (!dirty || saving) return;
    saving = true;
    await new Promise((r) => setTimeout(r, 300));
    store.setContent(file.id, draft, 'Edited on the canvas');
    baseText = draft;
    saving = false;
    toast(`Saved as v${file.version}`);
  }

  // ---- comments (same anchors as the file page) -------------------------------------------------
  let selection = $state<Sel | null>(null);
  let activeId = $state<string | null>(null);
  let reveal = $state(0);
  /** Comments start open where there's room beside the document. */
  let panelOpen = $state(typeof matchMedia === 'function' && matchMedia('(min-width: 1100px)').matches);
  let panel = $state<CommentsPanel>();
  let historyOpen = $state(false);

  const threads = $derived(store.threads(file.id));
  const sheetSize = $derived.by(() => {
    if (file.kind !== 'sheet' || text === undefined) return undefined;
    const g = parseCsv(text);
    return { rows: g.length, cols: Math.max(1, ...g.map((r) => r.length)) };
  });
  const resolved = $derived(new Map<string, ResolvedAnchor>(threads.map((t) => [t.root.id, resolveAnchor(t.root, text, file.version, sheetSize)])));
  const openThreads = $derived(threads.filter((t) => !t.root.resolvedAt));
  const anchors = (type: 'lines' | 'cells') =>
    openThreads.flatMap((t) => {
      const a = resolved.get(t.root.id)?.anchor;
      return a?.type === type ? [a] : [];
    });
  const lineRanges = $derived(anchors('lines').map((a) => (a.type === 'lines' ? { start: a.start, end: a.end } : { start: 0, end: 0 })));
  const cellRanges = $derived(anchors('cells').map((a) => (a.type === 'cells' ? a.range : '')));
  const elementPins = $derived(
    threads.flatMap((t) => (t.root.anchor?.type === 'element' ? [{ id: t.root.anchor.id, resolved: !!t.root.resolvedAt }] : [])),
  );
  const activeAnchor = $derived(activeId ? resolved.get(activeId)?.anchor : undefined);
  const activeLines = $derived(activeAnchor?.type === 'lines' ? { start: activeAnchor.start, end: activeAnchor.end } : null);
  const activeCells = $derived(activeAnchor?.type === 'cells' && parseRange(activeAnchor.range) ? activeAnchor.range : null);

  async function startComment() {
    if (!commentable) return;
    panelOpen = true;
    await tick();
    panel?.focusComposer();
  }
  async function stepThread(dir: 1 | -1) {
    if (!panelOpen) {
      panelOpen = true;
      await tick();
    }
    panel?.step(dir);
  }

  $effect(() => {
    void file.id;
    untrack(() => {
      editing = false;
      selection = null;
      activeId = null;
      historyOpen = false;
      if (edit && canEdit) begin();
    });
  });
  $effect(() => {
    if (win?.focused ?? true) ui.currentFolderId = file.folderId;
  });

  // ---- menus ------------------------------------------------------------------------------------
  const menu = $derived<MenuEntry[]>(itemMenu([file]).filter((e) => !('value' in e) || !['open', 'share', 'download'].includes(e.value)));
  function onMenu(v: string) {
    if (v === 'trash') {
      trashItems([file]);
      return wm.close(id);
    }
    runItemAction(v, [file]);
  }
  // A rename from the menu lands in ui.renamingId (the listings rename inline); here it opens a small dialog.
  let renameOpen = $state(false);
  let newName = $state('');
  $effect(() => {
    if (ui.renamingId !== file.id) return;
    untrack(() => {
      ui.renamingId = null;
      newName = file.name;
      renameOpen = true;
    });
  });
  function doRename() {
    const res = store.rename(file, newName.trim());
    if (!res.ok) return void toast.error(res.error);
    renameOpen = false;
    void goto(store.hrefOf(file), { replaceState: true });
  }

  /** Window keys only act on the focused window. */
  const onlyFocused = (defs: ShortcutDef[]) => defs.map((d) => ({ ...d, when: () => focused() && (d.when?.() ?? true) }));

  function close() {
    if (dirty) leaveAsk = true;
    else wm.close(id);
  }

  const status = $derived(
    saving
      ? { tone: 'info', label: 'Saving…' }
      : dirty
        ? { tone: 'warning', label: 'Unsaved changes' }
        : { tone: 'success', label: editing ? 'No changes yet' : 'Saved' },
  );

  onMount(() =>
    defineShortcuts(onlyFocused([
      { keys: 'e', description: 'Edit or stop editing', group: 'File', when: () => canEdit, run: toggleEdit },
      { keys: 'mod+s', description: 'Save a new version', group: 'File', allowInInput: true, when: () => editing, run: (e) => (e.preventDefault(), save()) },
      { keys: 'c', description: 'Comment on the selection', group: 'File', when: () => commentable, run: (e) => (e.preventDefault(), startComment()) },
      { keys: ']', description: 'Next comment thread', group: 'File', when: () => commentable, run: () => stepThread(1) },
      { keys: '[', description: 'Previous comment thread', group: 'File', when: () => commentable, run: () => stepThread(-1) },
      { keys: 'h', description: 'Version history', group: 'File', run: () => (historyOpen = true) },
      { keys: 'shift+c', description: 'Show or hide comments', group: 'File', when: () => commentable, run: () => (panelOpen = !panelOpen) },
      { keys: 'escape', description: 'Clear the selection', group: 'File', when: () => !!selection || !!activeId, run: () => ((selection = null), (activeId = null)) },
    ])),
  );
  onMount(() =>
    registerActions(() => !focused() ? [] : [
      { id: 'file:edit', label: editing ? 'Stop editing' : 'Edit this file', icon: Pencil, shortcut: 'e', run: toggleEdit, when: () => canEdit },
      { id: 'file:history', label: 'Open history', icon: History, shortcut: 'h', run: () => (historyOpen = true) },
      { id: 'file:share', label: 'Share this file…', icon: Share2, run: () => ui.shareItem(file) },
      { id: 'file:pull', label: 'Copy folio pull command', icon: Terminal, run: () => void copyText(pullCommand(file), 'command') },
    ]),
  );
</script>

{#snippet comments()}
  <CommentsPanel bind:this={panel} {file} {resolved} bind:selection bind:activeId onactivate={() => reveal++} onclose={() => (panelOpen = false)} />
{/snippet}

<Sheet
  title={file.name}
  aside={panelOpen && commentable ? comments : undefined}
  size={wide ? 'wide' : 'reading'}
  onclose={close}
  canEscape={() => !selection && !activeId && !editing}
  prev={step(at - 1)}
  next={step(at + 1)}
>
  {#snippet lead()}<Trail item={file} />{/snippet}
  {#snippet glyph()}<FileIcon kind={file.kind} name={file.name} size={16} />{/snippet}
  {#snippet actions()}
    {#if maximized()}
      {@render version()}
      {@render fileTools('sm', 'bottom')}
      <span class="sep"></span>
    {/if}
    {#if commentable}
      <Tool icon={MessageSquare} label="Comments" shortcut="shift+c" side="bottom" size="sm" pressed={panelOpen} badge={openThreads.length} onclick={() => (panelOpen = !panelOpen)} />
    {/if}
  {/snippet}
    {#if file.kind === 'markdown'}
    {#if editing}
      <div class="edit">
        <CodeEditor bind:value={draft} language="markdown" label="Markdown source" onsave={save} />
        <div class="preview"><MarkdownViewer source={draft} gutter={false} /></div>
      </div>
    {:else}
      <MarkdownViewer source={text ?? ''} bind:selection ranges={lineRanges} active={activeLines} {reveal} oncomment={startComment} />
    {/if}
  {:else if file.kind === 'sheet'}
    <SheetViewer
      bind:value={() => (editing ? draft : (text ?? '')), (v) => editing && (draft = v)}
      editable={editing}
      bind:selection
      ranges={cellRanges}
      active={activeCells}
      {reveal}
      oncomment={startComment}
    />
  {:else if file.kind === 'html'}
    {#if editing}
      <div class="edit">
        <CodeEditor bind:value={draft} language="html" label="HTML source" onsave={save} />
        <div class="preview"><HtmlViewer source={draft} title="Live preview of {file.name}" /></div>
      </div>
    {:else}
      <HtmlViewer source={text ?? ''} title={file.name} />
    {/if}
  {:else if file.kind === 'excalidraw' || file.kind === 'drawio'}
    <DiagramViewer {file} pins={elementPins} onpin={() => reveal++} />
  {:else if file.kind === 'form'}
    <FormCard {file} source={text ?? ''} />
  {:else}
    <GenericViewer {file} />
  {/if}
</Sheet>

{#snippet fileTools(size: 'sm' | 'md', side: 'top' | 'bottom')}
  {#if editing}
    <Tool icon={Save} label="Save" hint={dirty ? 'Save as a new version' : 'Nothing to save yet'} shortcut="mod+s" tone="accent" disabled={!dirty || saving} onclick={save} {size} {side} />
    <Tool icon={Undo2} label="Stop editing" hint={dirty ? 'Your unsaved changes are dropped' : undefined} shortcut="e" onclick={toggleEdit} {size} {side} />
    <span class="sep"></span>
  {:else if canEdit}
    <Tool icon={Pencil} label="Edit" hint="Saves as a new version" shortcut="e" onclick={toggleEdit} {size} {side} />
  {/if}
  {#if commentable}
    <Tool icon={MessageSquarePlus} label="Comment" hint="Select lines or cells first to anchor it" shortcut="c" onclick={startComment} {size} {side} />
  {/if}
  <Tool icon={History} label="History" hint="v{file.version} · every save is kept" shortcut="h" onclick={() => (historyOpen = true)} {size} {side} />
  <Tool icon={Download} label="Download" hint={formatSize(file.size)} onclick={() => download([file])} {size} {side} />
  {#if !editing}
    <span class="sep"></span>
    <Tool icon={Share2} label="Share" hint="Create a link anyone can open" tone="accent" onclick={() => ui.shareItem(file)} {size} {side} />
  {/if}
  <Tool icon={Ellipsis} label="More" menu={menu} onAction={onMenu} {size} {side} />
{/snippet}

{#snippet version()}
  <span class="status" data-tone={status.tone} title="{status.label} · updated {relativeTime(file.updatedAt)} by {store.actorName(file.updatedBy)}">
    {#if status.tone === 'success'}<Check size={14} aria-hidden="true" />{:else}<CircleDot size={14} aria-hidden="true" />{/if}
    v{file.version}
    <span class="sr">{status.label}</span>
  </span>
{/snippet}

<!-- The dock (bottom centre) and the version (bottom left) are islands; a maximised window shows them in its header. -->
{#if focused() && !maximized()}
<Island at="bc" id="dock" steady={dirty}>
  <Pod label="File">{@render fileTools('md', 'top')}</Pod>
</Island>
<Island at="bl" id="status" steady={dirty}>
  <Pod label="Version">{@render version()}</Pod>
</Island>
{/if}

<HistoryDrawer {file} bind:open={historyOpen} />
<Dialog bind:open={renameOpen} title="Rename" size="sm">
  <form id="canvas-rename" onsubmit={(e) => (e.preventDefault(), doRename())}>
    <TextField label="Name" bind:value={newName} />
  </form>
  {#snippet footer()}
    <Button onclick={() => (renameOpen = false)}>Cancel</Button>
    <Button variant="primary" type="submit" form="canvas-rename" disabled={!newName.trim() || newName === file.name}>Rename</Button>
  {/snippet}
</Dialog>
<ConfirmDialog
  bind:open={leaveAsk}
  title="Discard your changes?"
  description="You have unsaved edits to {file.name}."
  confirmLabel="Discard changes"
  cancelLabel="Keep editing"
  tone="danger"
  onconfirm={() => { leaveAsk = false; editing = false; }}
/>

<style>
  .edit {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-6);
    min-height: 60vh;
  }
  .status {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    height: var(--control-md);
    padding-inline: var(--space-3);
  }
  :global(.head) .status {
    height: var(--control-sm);
    padding-inline: var(--space-2);
    font: var(--type-label);
    font-variant-numeric: tabular-nums;
    color: var(--color-fg-muted);
  }
  .status[data-tone='success'] :global(svg) {
    color: var(--color-success);
  }
  .status[data-tone='warning'] {
    color: var(--color-warning);
  }
  .status[data-tone='info'] {
    color: var(--color-info);
  }
  /* separators in the header (the Pod styles them in islands) */
  :global(.head) .sep {
    width: 1px;
    height: var(--icon-sm);
    margin-inline: var(--space-1);
    background: var(--color-border);
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  @media (max-width: 900px) {
    .edit {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
