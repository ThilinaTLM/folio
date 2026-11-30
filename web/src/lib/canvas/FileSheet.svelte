<!--
  A file, popped up over its folder's graph (Sheet). The viewer is chosen by kind (lib/app/viewers);
  its tools live in the window header, so every open file carries its own; on phones, where the header has no room,
  they fall back to the dock (bottom left).
  Header: icon · name (click or F2 to rename in place) · mode switch and the viewer's own tools (device sizes,
  row/column actions: viewers/HeaderTools) · save (while editing) · share · More (the file's other actions, then
  previous / next and snapping, from Sheet) · window controls.
  Keys: e edit · mod+s save · F2 rename · j k next/previous file · f full viewport · esc close.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import {
    Check,
    Code,
    Columns,
    Eye,
    Loader,
    More,
    Pencil,
    Save,
    Share,
    Undo,
  } from '#lib/icons/index.ts';
  import { FileIcon, type MenuEntry } from '#lib/components/index.ts';
  import { anchorFor } from '#lib/app/ui.svelte.ts';
  import Confirm, { type ConfirmRequest } from './Confirm.svelte';
  import { download, itemMenu, runItemAction, trashItems } from '#lib/app/actions.ts';
  import { relativeTime } from '#lib/app/format.ts';
  import { registerActions } from '#lib/app/palette-actions.svelte.ts';
  import { defineShortcuts } from '#lib/app/shortcuts.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import DrawioEditor from '#lib/app/viewers/DrawioEditor.svelte';
  import ExcalidrawEditor from '#lib/app/viewers/ExcalidrawEditor.svelte';
  import GenericViewer from '#lib/app/viewers/GenericViewer.svelte';
  import { provideHeader } from '#lib/app/viewers/header.svelte.ts';
  import Tray from '#lib/app/viewers/Tray.svelte';
  import HtmlEditor from '#lib/app/viewers/HtmlEditor.svelte';
  import HtmlViewer from '#lib/app/viewers/HtmlViewer.svelte';
  import MarkdownEditor from '#lib/app/viewers/MarkdownEditor.svelte';
  import MarkdownViewer from '#lib/app/viewers/MarkdownViewer.svelte';
  import SheetViewer from '#lib/app/viewers/SheetViewer.svelte';
  import { store, type FileItem } from '#lib/store/index.ts';
  import ContentState from '#lib/app/ContentState.svelte';
  import { useRawUrl, useText } from '#lib/store/content.svelte.ts';
  import { loadBlob } from '#lib/store/content.ts';
  import { resolveAssetPath } from '#lib/app/viewers/markdown-assets.ts';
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
  /** Where the viewers' own header tools land (HeaderTools): beside the mode switch, or in the phone dock. */
  const hdr = provideHeader();
  const id = win?.id ?? '';
  const focused = () => win?.focused ?? true;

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
  // `editing` is a draft session; `mode` is what the window shows. Going back to the preview with unsaved changes
  // keeps the draft (the preview shows it, the save tool still says so); a clean preview ends the session.
  type Mode = 'view' | 'edit' | 'live' | 'split' | 'source';
  let editing = $state(false);
  let mode = $state<Mode>('view');
  /** The edit mode `e` returns to: the layout last used. */
  let lastEdit = $state<Exclude<Mode, 'view'>>('live');
  let draft = $state('');
  let baseText = $state('');
  let saving = $state(false);
  /** Discarding a draft can't be undone: it is confirmed in place, at the control that asked. */
  let ask = $state<ConfirmRequest | null>(null);
  const dirty = $derived(editing && draft !== baseText);
  /** The editor is on screen (not the preview of a draft). */
  const editorOn = $derived(editing && mode !== 'view');
  /** HTML edits as source, alone or beside a live preview; Markdown as Live or Source; the rest edit in place. */
  const sourceKind = $derived(file.kind === 'markdown' || file.kind === 'html');
  /** The edit mode `e` opens: the one last used, if this kind has it (Markdown: Live or Source; HTML: Split or Source). */
  const editMode = $derived.by<Mode>(() => {
    if (!sourceKind) return 'edit';
    if (file.kind === 'markdown') return lastEdit === 'source' ? 'source' : 'live';
    return lastEdit === 'source' ? 'source' : 'split';
  });
  /** A document you read keeps its measure and padding; every other kind runs to the window's edges. */
  const reading = $derived(file.kind === 'markdown' && !editorOn);
  /** What the viewers show: the draft while there is one. */
  const shown = $derived(editing ? draft : (text ?? ''));

  function begin() {
    baseText = text ?? '';
    draft = baseText;
    editing = true;
  }
  function setMode(m: Mode) {
    if (!canEdit || m === mode) return;
    if (m === 'view') {
      mode = 'view';
      if (!dirty) editing = false;
      return;
    }
    if (!editing) begin();
    mode = m;
    lastEdit = m;
  }
  function toggleEdit() {
    if (!canEdit) return;
    setMode(editorOn ? 'view' : editMode);
  }
  function discard() {
    editing = false;
    mode = 'view';
    saveError = '';
  }
  /** Ticking a task box in Read mode is a light edit: it starts (or continues) a draft without opening the editor. */
  function tick(next: string) {
    if (!canEdit) return;
    if (!editing) begin();
    draft = next;
  }
  /** A relative image path of the document, as a signed URL of the file it points to in the tree. */
  const assets = new Map<string, Promise<{ url: string; expiresAt: number } | undefined>>();
  async function resolveAsset(src: string): Promise<string | undefined> {
    const path = resolveAssetPath(store.pathOf(parent), src);
    if (!path) return undefined;
    const known = await assets.get(path);
    if (known && known.expiresAt - 30_000 > Date.now()) return known.url;
    const item = store.resolve(path);
    const minted =
      item?.type === 'file'
        ? store.rawUrl(item.id).catch(() => undefined)
        : Promise.resolve(undefined);
    assets.set(path, minted);
    return (await minted)?.url;
  }
  /** A failed save keeps the editor as it is: the text stays and the state says "retry". */
  let saveError = $state('');
  let progress = $state(0);
  /** A beat of "Saved" on the save tool after a save lands. */
  let justSaved = $state(false);
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  async function save() {
    if (!dirty || saving) return;
    saving = true;
    saveError = '';
    progress = 0;
    const sent = draft;
    try {
      await store.saveContent(file, sent, (l, t) => (progress = t ? l / t : 0));
      baseText = sent;
      justSaved = true;
      clearTimeout(savedTimer);
      savedTimer = setTimeout(() => (justSaved = false), 1600);
      // saved from the preview: nothing left to edit (the save tool stays for its beat of "Saved")
      if (mode === 'view' && draft === sent) editing = false;
    } catch (e) {
      saveError = e instanceof Error ? e.message : 'Could not save';
    } finally {
      saving = false;
    }
  }

  // A save upserts a new object for the same file: only a different file (previous / next) resets the session.
  const fileId = $derived(file.id);
  $effect(() => {
    void fileId;
    untrack(() => {
      editing = false;
      mode = 'view';
      saveError = '';
      wantsEdit = edit;
    });
  });
  // `?edit` (a new document) starts editing as soon as the content is here, once per file
  let wantsEdit = $state(false);
  $effect(() => {
    if (wantsEdit && canEdit) {
      wantsEdit = false;
      untrack(() => setMode(editMode));
    }
  });
  $effect(() => {
    if (win?.focused ?? true) ui.currentFolderId = file.folderId;
  });

  // ---- menus ------------------------------------------------------------------------------------
  const menu = $derived.by<MenuEntry[]>(() => {
    const kept = itemMenu([file]).filter(
      (e) => !('value' in e) || !['open', 'share'].includes(e.value),
    );
    // dropping entries can leave a separator at either end or two in a row
    const isSep = (e?: MenuEntry) => !!e && 'type' in e && e.type === 'separator';
    const tidy = kept.filter(
      (e, i) => !isSep(e) || (i > 0 && i < kept.length - 1 && !isSep(kept[i - 1])),
    );
    return dirty
      ? [
          { value: 'discard', label: 'Discard changes', icon: Undo, danger: true },
          { type: 'separator' },
          ...tidy,
        ]
      : tidy;
  });
  function onMenu(v: string) {
    if (v === 'discard')
      return void (ask = {
        anchor: anchorFor(),
        message: `Drop your unsaved edits to ${file.name}?`,
        confirmLabel: 'Discard changes',
        run: discard,
      });
    if (v === 'rename') return void (renaming = true); // the title, in place
    if (v === 'trash') {
      trashItems([file]);
      return wm.close(id);
    }
    runItemAction(v, [file]);
  }
  // A rename from the menu lands in ui.renamingId (the listings rename inline); here it edits the window's title.
  let renaming = $state(false);
  $effect(() => {
    if (ui.renamingId !== file.id) return;
    untrack(() => {
      ui.renamingId = null;
      renaming = true;
    });
  });
  function rename(name: string) {
    // `file` is a prop of the view for the old URL: once the store has the new name it no longer resolves,
    // so everything that is needed afterwards is read first and the window is retargeted in the same tick.
    const item = file;
    const res = store.rename(item, name);
    if (!res.ok) return res.error;
    wm.retarget(id, store.hrefOf(store.file(item.id) ?? item));
  }

  /** Window keys only act on the focused window. */
  const onlyFocused = (defs: ShortcutDef[]) =>
    defs.map((d) => ({ ...d, when: () => focused() && (d.when?.() ?? true) }));

  function close() {
    if (!dirty) return wm.close(id);
    ask = {
      anchor: anchorFor(),
      message: `Close and drop your unsaved edits to ${file.name}?`,
      confirmLabel: 'Discard and close',
      align: 'end',
      run: () => {
        editing = false;
        wm.close(id);
      },
    };
  }

  /** The save tool is the save state: its glyph, colour and tooltip say whether there is anything to save. */
  const saveState = $derived.by(() => {
    const pct = progress > 0 && progress < 1 ? ` ${Math.round(progress * 100)}%` : '';
    if (saving) return { state: 'saving', label: `Saving…${pct}`, hint: undefined };
    if (saveError) return { state: 'failed', label: 'Save failed, try again', hint: saveError };
    if (dirty) return { state: 'dirty', label: 'Save', hint: 'Unsaved changes' };
    if (justSaved) return { state: 'saved', label: 'Saved', hint: undefined };
    return {
      state: 'clean',
      label: 'Nothing to save',
      hint: `Updated ${relativeTime(file.updatedAt)} by ${store.actorName(file.updatedBy)}`,
    };
  });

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
              label: editorOn ? 'Back to the preview' : 'Edit this file',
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
  size={reading ? 'reading' : 'wide'}
  flush={!reading}
  bind:renaming
  onrename={rename}
  onclose={close}
  canEscape={() => !editorOn}
  prev={step(at - 1)}
  next={step(at + 1)}
  {menu}
  onmenu={onMenu}
>
  {#snippet glyph()}<FileIcon kind={file.kind} name={file.name} size={16} />{/snippet}
  {#snippet lead()}
    {#if !wm.narrow}{@render leadTools('sm', 'bottom')}{/if}
  {/snippet}
  {#snippet actions()}
    {#if !wm.narrow}
      {@render fileTools('sm', 'bottom')}
    {/if}
  {/snippet}
  {#if waiting}
    <ContentState name={file.name} error={content.error} onretry={content.reload} />
  {:else if file.kind === 'markdown'}
    {#if editorOn}
      {#key file.id}
        <MarkdownEditor
          bind:value={draft}
          bind:layout={() => (mode === 'source' ? 'source' : 'live'), (l) => setMode(l)}
          {resolveAsset}
          onsave={save}
        />
      {/key}
    {:else}
      <MarkdownViewer source={shown} {resolveAsset} onedit={canEdit ? tick : undefined} />
    {/if}
  {:else if file.kind === 'sheet'}
    <SheetViewer
      bind:value={() => shown, (v) => editing && (draft = v)}
      editable={editorOn}
      delimiter={/\.tsv$/i.test(file.name) ? '\t' : undefined}
    />
  {:else if file.kind === 'html'}
    {#if editorOn}
      <HtmlEditor
        bind:value={draft}
        bind:layout={() => (mode === 'source' ? 'source' : 'split'), (l) => setMode(l)}
        flush
        title="Live preview of {file.name}"
        onsave={save}
      />
    {:else if editing}
      <HtmlViewer source={draft} title={file.name} />
    {:else}
      <HtmlViewer src={raw.url} title={file.name} />
    {/if}
  {:else if file.kind === 'excalidraw'}
    {#key file.id}
      <ExcalidrawEditor
        bind:value={() => shown, (v) => editing && (draft = v)}
        editing={editorOn}
      />
    {/key}
  {:else if file.kind === 'drawio'}
    {#key file.id}
      <DrawioEditor
        bind:value={() => shown, (v) => editing && (draft = v)}
        editing={editorOn}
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
      load={() => loadBlob({ base: `/api/files/${file.id}` }, file.id, file.hash)}
    />
  {/if}
</Sheet>

<!-- Left of the header, after the title: the mode switch (preview / split / source, or view / edit), then the
     viewer's own tools. Nothing here is filled with the accent: the content is what should draw the eye. -->
{#snippet leadTools(size: 'sm' | 'md', side: 'right' | 'bottom')}
  {#if canEdit}
    <Tray label="Mode">
      {#if file.kind === 'markdown'}
        <Tool
          icon={Eye}
          label="Read"
          hint={dirty
            ? 'Your changes stay until you save or discard them'
            : 'Task boxes can be ticked here'}
          shortcut={editorOn ? 'e' : undefined}
          pressed={mode === 'view'}
          onclick={() => setMode('view')}
          {size}
          {side}
        />
        <Tool
          icon={Pencil}
          label="Live"
          hint="Edit with the formatting shown in place; the syntax appears on the line you are on"
          shortcut={!editorOn && editMode === 'live' ? 'e' : undefined}
          pressed={mode === 'live'}
          onclick={() => setMode('live')}
          {size}
          {side}
        />
        <Tool
          icon={Code}
          label="Source"
          hint="Plain Markdown, saved exactly as typed"
          shortcut={!editorOn && editMode === 'source' ? 'e' : undefined}
          pressed={mode === 'source'}
          onclick={() => setMode('source')}
          {size}
          {side}
        />
      {:else if sourceKind}
        <Tool
          icon={Eye}
          label="Preview"
          hint={dirty ? 'Your changes stay until you save or discard them' : undefined}
          shortcut={editorOn ? 'e' : undefined}
          pressed={mode === 'view'}
          onclick={() => setMode('view')}
          {size}
          {side}
        />
        <Tool
          icon={Columns}
          label="Split"
          hint="Source beside a live preview; scripts only run in its sandbox"
          shortcut={!editorOn && editMode === 'split' ? 'e' : undefined}
          pressed={mode === 'split'}
          onclick={() => setMode('split')}
          {size}
          {side}
        />
        <Tool
          icon={Code}
          label="Source"
          hint="HTML is saved as-is"
          shortcut={!editorOn && editMode === 'source' ? 'e' : undefined}
          pressed={mode === 'source'}
          onclick={() => setMode('source')}
          {size}
          {side}
        />
      {:else}
        <Tool
          icon={Eye}
          label="View"
          hint={dirty ? 'Your changes stay until you save or discard them' : undefined}
          shortcut={editorOn ? 'e' : undefined}
          pressed={mode === 'view'}
          onclick={() => setMode('view')}
          {size}
          {side}
        />
        <Tool
          icon={Pencil}
          label="Edit"
          shortcut={editorOn ? undefined : 'e'}
          pressed={mode === 'edit'}
          onclick={() => setMode('edit')}
          {size}
          {side}
        />
      {/if}
    </Tray>
  {/if}
  {#each hdr.entries as entry (entry)}{@render entry.tools(size, side)}{/each}
{/snippet}

<!-- Right of the header: the save state, then the file's own actions (download lives in More). -->
{#snippet fileTools(size: 'sm' | 'md', side: 'right' | 'bottom')}
  {#if editing || saving || justSaved}
    <span class="save" data-state={saveState.state}>
      <Tool
        icon={saveState.state === 'saving' ? Loader : saveState.state === 'saved' ? Check : Save}
        label={saveState.label}
        hint={saveState.hint}
        shortcut={dirty ? 'mod+s' : undefined}
        badge={saveState.state === 'dirty' || saveState.state === 'failed'}
        onclick={save}
        {size}
        {side}
      />
    </span>
  {/if}
  <Tool
    icon={Share}
    label="Share"
    hint="Create a link anyone can open"
    onclick={(e) => ui.shareItem(file, e.currentTarget as HTMLElement)}
    {size}
    {side}
  />
  {#if wm.narrow}
    <Tool icon={More} label="More" {menu} onAction={onMenu} menuAlign="end" {size} {side} />
  {/if}
{/snippet}

<!-- Phones only: the header has no room, so the tools stay in the dock (bottom left). -->
{#if focused() && wm.narrow}
  <Island at="bl" id="dock" steady={dirty}>
    <Pod orientation="vertical" label="File">
      {@render leadTools('md', 'right')}
      {@render fileTools('md', 'right')}
    </Pod>
  </Island>
{/if}

<Confirm bind:request={ask} />

<style>
  /* The save tool carries the save state: quiet when there is nothing to save, a warning dot for unsaved
     changes, a spinner while saving, a check for a beat after, danger when it failed. */
  .save {
    display: inline-flex;
  }
  .save[data-state='clean'] :global(.tool) {
    color: var(--color-fg-subtle);
    cursor: default;
  }
  .save[data-state='clean'] :global(.tool:hover) {
    background: transparent;
  }
  .save[data-state='dirty'] :global(.tool) {
    color: var(--color-fg);
  }
  .save[data-state='saving'] :global(.tool) {
    color: var(--color-fg-muted);
    cursor: progress;
  }
  .save[data-state='saving'] :global(svg) {
    animation: spin 800ms linear infinite;
  }
  .save[data-state='saved'] :global(.tool) {
    color: var(--color-success);
  }
  .save[data-state='failed'] :global(.tool) {
    color: var(--color-danger);
  }
  .save :global(.badge[data-dot]) {
    top: 4px;
    right: 4px;
    width: 7px;
    height: 7px;
    background: var(--color-warning);
  }
  .save[data-state='failed'] :global(.badge[data-dot]) {
    background: var(--color-danger);
  }
  @media (prefers-reduced-motion: reduce) {
    .save :global(svg) {
      animation: none !important;
    }
  }
</style>
