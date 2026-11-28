<!--
  A file, popped up over its folder's graph (Sheet). The viewer is chosen by kind (lib/app/viewers);
  the dock is an island (a column, bottom right); a maximised window shows its tools in the header instead.
  Header: icon · name · save state · previous/next file · window controls.
  Keys: e edit · mod+s save · j k next/previous file · f full viewport · esc close.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { toast } from '@ui-sdk/svelte/toast';
  import Check from '@lucide/svelte/icons/check';
  import CircleDot from '@lucide/svelte/icons/circle-dot';
  import Download from '@lucide/svelte/icons/download';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Save from '@lucide/svelte/icons/save';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import { Button, ConfirmDialog, Dialog, FileIcon, TextField, type MenuEntry } from '#lib/components/index.ts';
  import { download, itemMenu, runItemAction, trashItems } from '#lib/app/actions.ts';
  import { formatSize, relativeTime } from '#lib/app/format.ts';
  import { registerActions } from '#lib/app/palette-actions.svelte.ts';
  import { defineShortcuts } from '#lib/app/shortcuts.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import CodeEditor from '#lib/app/viewers/CodeEditor.svelte';
  import DiagramViewer from '#lib/app/viewers/DiagramViewer.svelte';
  import FormCard from '#lib/app/viewers/FormCard.svelte';
  import GenericViewer from '#lib/app/viewers/GenericViewer.svelte';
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

  /** `edit` starts in edit mode (a new document). */
  let { file, edit = false }: { file: FileItem; edit?: boolean } = $props();

  const win = useWindow();
  const id = win?.id ?? '';
  const focused = () => win?.focused ?? true;
  const maximized = () => win?.maximized ?? false;

  const text = $derived(store.content(file.id));
  const canEdit = $derived(file.kind === 'markdown' || file.kind === 'sheet' || file.kind === 'html');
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
    store.setContent(file.id, draft);
    baseText = draft;
    saving = false;
    toast('Saved');
  }

  $effect(() => {
    void file.id;
    untrack(() => {
      editing = false;
      if (edit && canEdit) begin();
    });
  });
  $effect(() => {
    if (win?.focused ?? true) ui.currentFolderId = file.folderId;
  });

  // ---- menus ------------------------------------------------------------------------------------
  const menu = $derived.by<MenuEntry[]>(() => {
    const kept = itemMenu([file]).filter((e) => !('value' in e) || !['open', 'share', 'download'].includes(e.value));
    // dropping entries can leave a separator at either end or two in a row
    const isSep = (e?: MenuEntry) => !!e && !('value' in e);
    return kept.filter((e, i) => !isSep(e) || (i > 0 && i < kept.length - 1 && !isSep(kept[i - 1])));
  });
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
      { keys: 'mod+s', description: 'Save', group: 'File', allowInInput: true, when: () => editing, run: (e) => (e.preventDefault(), save()) },
    ])),
  );
  onMount(() =>
    registerActions(() => !focused() ? [] : [
      { id: 'file:edit', label: editing ? 'Stop editing' : 'Edit this file', icon: Pencil, shortcut: 'e', run: toggleEdit, when: () => canEdit },
      { id: 'file:share', label: 'Share this file…', icon: Share2, run: () => ui.shareItem(file) },
    ]),
  );
</script>

<Sheet
  title={file.name}
  size={wide ? 'wide' : 'reading'}
  onclose={close}
  canEscape={() => !editing}
  prev={step(at - 1)}
  next={step(at + 1)}
>
  {#snippet glyph()}<FileIcon kind={file.kind} name={file.name} size={16} />{/snippet}
  {#snippet meta()}{@render saveState()}{/snippet}
  {#snippet actions()}
    {#if maximized()}
      {@render fileTools('sm', 'bottom')}
    {/if}
  {/snippet}
  {#if file.kind === 'markdown'}
    {#if editing}
      <div class="edit">
        <CodeEditor bind:value={draft} language="markdown" label="Markdown source" onsave={save} />
        <div class="preview"><MarkdownViewer source={draft} /></div>
      </div>
    {:else}
      <MarkdownViewer source={text ?? ''} />
    {/if}
  {:else if file.kind === 'sheet'}
    <SheetViewer
      bind:value={() => (editing ? draft : (text ?? '')), (v) => editing && (draft = v)}
      editable={editing}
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
    <DiagramViewer {file} />
  {:else if file.kind === 'form'}
    <FormCard {file} source={text ?? ''} />
  {:else}
    <GenericViewer {file} />
  {/if}
</Sheet>

{#snippet fileTools(size: 'sm' | 'md', side: 'left' | 'bottom')}
  {#if editing}
    <Tool icon={Save} label="Save" hint={dirty ? undefined : 'Nothing to save yet'} shortcut="mod+s" tone="accent" disabled={!dirty || saving} onclick={save} {size} {side} />
    <Tool icon={Undo2} label="Stop editing" hint={dirty ? 'Your unsaved changes are dropped' : undefined} shortcut="e" onclick={toggleEdit} {size} {side} />
    <span class="sep"></span>
  {:else if canEdit}
    <Tool icon={Pencil} label="Edit" shortcut="e" onclick={toggleEdit} {size} {side} />
  {/if}
  <Tool icon={Download} label="Download" hint={formatSize(file.size)} onclick={() => download([file])} {size} {side} />
  {#if !editing}
    <span class="sep"></span>
    <Tool icon={Share2} label="Share" hint="Create a link anyone can open" tone="accent" onclick={() => ui.shareItem(file)} {size} {side} />
  {/if}
  <Tool icon={Ellipsis} label="More" menu={menu} onAction={onMenu} menuAlign="end" {size} {side} />
{/snippet}

{#snippet saveState()}
  <span class="status" data-tone={status.tone} title="{status.label} · updated {relativeTime(file.updatedAt)} by {store.actorName(file.updatedBy)}">
    {#if status.tone === 'success'}<Check size={14} aria-hidden="true" />{:else}<CircleDot size={14} aria-hidden="true" />{/if}
    {status.label}
  </span>
{/snippet}

<!-- The dock (bottom right); a maximised window shows these tools in its header. -->
{#if focused() && !maximized()}
<Island at="br" id="dock" steady={dirty}>
  <Pod orientation="vertical" label="File">{@render fileTools('md', 'left')}</Pod>
</Island>
{/if}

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
    font: var(--type-caption);
    font-variant-numeric: tabular-nums;
    color: var(--color-fg-muted);
    white-space: nowrap;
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
  @media (max-width: 900px) {
    .edit {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
