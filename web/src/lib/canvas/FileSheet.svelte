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
  import { Check, Dot, Download, More, Pencil, Save, Share, Undo } from '#lib/icons/index.ts';
  import {
    Button,
    ConfirmDialog,
    Dialog,
    FileIcon,
    Icon,
    TextField,
    type MenuEntry,
  } from '#lib/components/index.ts';
  import { download, itemMenu, runItemAction, trashItems } from '#lib/app/actions.ts';
  import { formatSize, relativeTime } from '#lib/app/format.ts';
  import { registerActions } from '#lib/app/palette-actions.svelte.ts';
  import { defineShortcuts } from '#lib/app/shortcuts.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import DrawioEditor from '#lib/app/viewers/DrawioEditor.svelte';
  import ExcalidrawEditor from '#lib/app/viewers/ExcalidrawEditor.svelte';
  import GenericViewer from '#lib/app/viewers/GenericViewer.svelte';
  import HtmlEditor from '#lib/app/viewers/HtmlEditor.svelte';
  import HtmlViewer from '#lib/app/viewers/HtmlViewer.svelte';
  import MarkdownEditor from '#lib/app/viewers/MarkdownEditor.svelte';
  import MarkdownViewer from '#lib/app/viewers/MarkdownViewer.svelte';
  import SheetViewer from '#lib/app/viewers/SheetViewer.svelte';
  import { store, type FileItem } from '#lib/store/index.ts';
  import ContentState from '#lib/app/ContentState.svelte';
  import { useRawUrl, useText } from '#lib/store/content.svelte.ts';
  import { BUNDLE_CONTENT_TYPE } from '@folio/shared';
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

  // Content loads on open (cache, then a conditional request); files with an inline viewer use a signed URL instead.
  /** A bundle's content is its manifest: it is viewed through the signed URL and has no text editor. */
  const bundle = $derived(file.contentType === BUNDLE_CONTENT_TYPE);
  const content = useText(() => (file.kind === 'file' || bundle ? undefined : file));
  const raw = useRawUrl(
    () => file,
    undefined,
    () => file.kind === 'html' || file.kind === 'file',
  );
  const text = $derived(content.text);
  /** Editing waits for the content, so a save can never replace a file with an empty draft. */
  /** Kinds that cannot show anything before their text is here (HTML and files go through the signed URL). */
  const waiting = $derived(
    !bundle &&
      ['markdown', 'sheet', 'excalidraw', 'drawio'].includes(file.kind) &&
      text === undefined,
  );
  const canEdit = $derived(file.kind !== 'file' && !bundle && text !== undefined);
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
  const wide = $derived(
    editing ||
      file.kind === 'sheet' ||
      file.kind === 'excalidraw' ||
      file.kind === 'drawio' ||
      file.kind === 'html',
  );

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
  /** A failed save keeps the editor as it is: the text stays and the state says "retry". */
  let saveError = $state('');
  let progress = $state(0);
  async function save() {
    if (!dirty || saving) return;
    saving = true;
    saveError = '';
    progress = 0;
    const sent = draft;
    try {
      await store.saveContent(file, sent, (l, t) => (progress = t ? l / t : 0));
      baseText = sent;
      toast('Saved');
    } catch (e) {
      saveError = e instanceof Error ? e.message : 'Could not save';
    } finally {
      saving = false;
    }
  }

  $effect(() => {
    void file.id;
    untrack(() => {
      editing = false;
      saveError = '';
      wantsEdit = edit;
    });
  });
  // `?edit` (a new document) starts editing as soon as the content is here, once per file
  let wantsEdit = $state(false);
  $effect(() => {
    if (wantsEdit && canEdit) {
      wantsEdit = false;
      untrack(begin);
    }
  });
  $effect(() => {
    if (win?.focused ?? true) ui.currentFolderId = file.folderId;
  });

  // ---- menus ------------------------------------------------------------------------------------
  const menu = $derived.by<MenuEntry[]>(() => {
    const kept = itemMenu([file]).filter(
      (e) => !('value' in e) || !['open', 'share', 'download'].includes(e.value),
    );
    // dropping entries can leave a separator at either end or two in a row
    const isSep = (e?: MenuEntry) => !!e && !('value' in e);
    return kept.filter(
      (e, i) => !isSep(e) || (i > 0 && i < kept.length - 1 && !isSep(kept[i - 1])),
    );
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
    void goto(store.hrefOf(store.file(file.id) ?? file), { replace: true });
  }

  /** Window keys only act on the focused window. */
  const onlyFocused = (defs: ShortcutDef[]) =>
    defs.map((d) => ({ ...d, when: () => focused() && (d.when?.() ?? true) }));

  function close() {
    if (dirty) leaveAsk = true;
    else wm.close(id);
  }

  const status = $derived(
    saving
      ? {
          tone: 'info',
          label:
            progress > 0 && progress < 1 ? `Saving… ${Math.round(progress * 100)}%` : 'Saving…',
        }
      : saveError
        ? { tone: 'danger', label: 'Save failed' }
        : dirty
          ? { tone: 'warning', label: 'Unsaved changes' }
          : { tone: 'success', label: editing ? 'No changes yet' : 'Saved' },
  );

  onMount(() =>
    defineShortcuts(
      onlyFocused([
        {
          keys: 'e',
          description: 'Edit or stop editing',
          group: 'File',
          when: () => canEdit,
          run: toggleEdit,
        },
        {
          keys: 'mod+s',
          description: 'Save',
          group: 'File',
          allowInInput: true,
          when: () => editing,
          run: (e) => (e.preventDefault(), save()),
        },
      ]),
    ),
  );
  onMount(() =>
    registerActions(() =>
      !focused()
        ? []
        : [
            {
              id: 'file:edit',
              label: editing ? 'Stop editing' : 'Edit this file',
              icon: Pencil,
              shortcut: 'e',
              run: toggleEdit,
              when: () => canEdit,
            },
            {
              id: 'file:share',
              label: 'Share this file',
              icon: Share,
              run: () => ui.shareItem(file),
            },
          ],
    ),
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
  {#if waiting}
    <ContentState name={file.name} error={content.error} onretry={content.reload} />
  {:else if file.kind === 'markdown'}
    {#if editing}
      <MarkdownEditor bind:value={draft} onsave={save} />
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
      <HtmlEditor bind:value={draft} title="Live preview of {file.name}" onsave={save} />
    {:else}
      <HtmlViewer src={raw.url} title={file.name} />
    {/if}
  {:else if file.kind === 'excalidraw'}
    {#key file.id}
      <ExcalidrawEditor
        bind:value={() => (editing ? draft : (text ?? '')), (v) => editing && (draft = v)}
        {editing}
      />
    {/key}
  {:else if file.kind === 'drawio'}
    {#key file.id}
      <DrawioEditor
        bind:value={() => (editing ? draft : (text ?? '')), (v) => editing && (draft = v)}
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
      ondownload={() => download([file])}
    />
  {/if}
</Sheet>

{#snippet fileTools(size: 'sm' | 'md', side: 'left' | 'bottom')}
  {#if editing}
    <Tool
      icon={Save}
      label="Save"
      hint={dirty ? undefined : 'Nothing to save yet'}
      shortcut="mod+s"
      tone="accent"
      disabled={!dirty || saving}
      onclick={save}
      {size}
      {side}
    />
    <Tool
      icon={Undo}
      label="Stop editing"
      hint={dirty ? 'Your unsaved changes are dropped' : undefined}
      shortcut="e"
      onclick={toggleEdit}
      {size}
      {side}
    />
    <span class="sep"></span>
  {:else if canEdit}
    <Tool icon={Pencil} label="Edit" shortcut="e" onclick={toggleEdit} {size} {side} />
  {/if}
  <Tool
    icon={Download}
    label="Download"
    hint={formatSize(file.size)}
    onclick={() => download([file])}
    {size}
    {side}
  />
  {#if !editing}
    <span class="sep"></span>
    <Tool
      icon={Share}
      label="Share"
      hint="Create a link anyone can open"
      tone="accent"
      onclick={() => ui.shareItem(file)}
      {size}
      {side}
    />
  {/if}
  <Tool icon={More} label="More" {menu} onAction={onMenu} menuAlign="end" {size} {side} />
{/snippet}

{#snippet saveState()}
  <span
    class="status"
    data-tone={status.tone}
    title="{status.label} · updated {relativeTime(file.updatedAt)} by {store.actorName(
      file.updatedBy,
    )}"
  >
    {#if status.tone === 'success'}<Icon
        icon={Check}
        style="width: 14px; height: 14px"
      />{:else}<Icon icon={Dot} style="width: 14px; height: 14px" />{/if}
    {status.label}
    {#if saveError}<button type="button" class="retry" onclick={save} title={saveError}
        >Retry</button
      >{/if}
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
    <Button
      variant="primary"
      type="submit"
      form="canvas-rename"
      disabled={!newName.trim() || newName === file.name}>Rename</Button
    >
  {/snippet}
</Dialog>
<ConfirmDialog
  bind:open={leaveAsk}
  title="Discard your changes?"
  description="You have unsaved edits to {file.name}."
  confirmLabel="Discard changes"
  cancelLabel="Keep editing"
  tone="danger"
  onconfirm={() => {
    leaveAsk = false;
    editing = false;
  }}
/>

<style>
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
  .status[data-tone='danger'] {
    color: var(--color-danger);
  }
  .retry {
    padding: 0 var(--space-1);
    font: inherit;
    color: var(--color-accent);
    background: none;
    border: 0;
    text-decoration: underline;
    cursor: pointer;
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
</style>
