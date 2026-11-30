<!--
  The app: a canvas with a window manager. No sidebar, no top bar. The folder graph fills the window; everything
  else opens in floating windows over it (lib/canvas/wm.svelte.ts): several at once, dragged, resized, snapped,
  minimised to the tray (bottom right). Controls sit in islands, tabs on the window's edges. Always present: home and
  the prompt (tl), places and the account (tr).
  Every URL lands on routes/(app)/[...rest]; this layout opens or focuses its window, and the URL follows the
  focused window (or the folder, when the graph has focus).
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount, untrack, type Snippet } from 'svelte';
  import { Keyboard, Settings, Shield, SignOut, SunMoon } from '#lib/icons/index.ts';
  import { Avatar, LogoMark, Wordmark, type MenuEntry } from '#lib/components/index.ts';
  import { formatSize } from '#lib/app/format.ts';
  import { undoLast } from '#lib/app/actions.ts';
  import MoveFlyout from '#lib/app/MoveFlyout.svelte';
  import ShareFlyout from '#lib/app/ShareFlyout.svelte';
  import { defineShortcuts } from '#lib/app/shortcuts.ts';
  import { trackActions, ui } from '#lib/app/ui.svelte.ts';
  import { store } from '#lib/store/index.ts';
  import { pasteFiles, uploadFromTransfer } from '#lib/store/upload.svelte.ts';
  import UploadTray from '#lib/app/UploadTray.svelte';
  import SyncStatus from '#lib/app/SyncStatus.svelte';
  import { FolderCanvas, Island, Places, Pod, Prompt, Stage, Tool, Windows, wm } from './index.ts';
  import { resolveView, target } from './views.ts';
  import { backdrop, toggleTheme } from './nav.ts';

  let { children }: { children: Snippet } = $props();

  wm.init(target, (id) => store.hrefOf(store.folder(id) ?? store.root));

  // URL → windows. A file opened from its node grows out of that node.
  $effect(() => {
    const url = page.url;
    untrack(() => {
      const v = resolveView(url.pathname + url.search);
      const node =
        v?.type === 'window' && v.item
          ? document.querySelector(`[data-node="${v.item.id}"] .main`)
          : null;
      const r = node?.getBoundingClientRect();
      wm.sync(url, r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
    });
  });

  const folder = $derived(backdrop());
  const focusedView = $derived(wm.top ? resolveView(wm.top.href) : null);
  const focusedItem = $derived(focusedView?.type === 'window' ? focusedView.item : undefined);

  const account = $derived<MenuEntry[]>([
    { type: 'label', label: store.me?.name ?? '' },
    { value: 'settings', label: 'Settings', icon: Settings },
    ...(store.me?.role === 'admin'
      ? [{ value: 'admin', label: 'Admin', icon: Shield } as MenuEntry]
      : []),
    { value: 'theme', label: 'Toggle theme', icon: SunMoon },
    { value: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard, shortcut: '?' },
    { type: 'separator' },
    { value: 'sign-out', label: 'Sign out', icon: SignOut },
  ]);
  function onAccount(v: string) {
    if (v === 'settings') void goto('/settings');
    else if (v === 'admin') void goto('/admin');
    else if (v === 'theme') toggleTheme();
    else if (v === 'shortcuts') ui.shortcuts = true;
    else void store.logout();
  }

  // Flyouts without a trigger of their own anchor to whatever the user just pressed.
  onMount(trackActions);

  // Load the trash list early (Trash and the palette read it); the tree has no trashed items.
  onMount(() => void store.loadTrash().catch(() => {}));

  // Drop files (or folders) anywhere to upload them into the folder on screen; paste files too.
  onMount(() => {
    const folderId = () => ui.currentFolderId ?? store.rootId;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e) || !e.dataTransfer) return;
      e.preventDefault();
      void uploadFromTransfer(e.dataTransfer, folderId());
    };
    const paste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      pasteFiles(e, folderId());
    };
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    addEventListener('paste', paste);
    return () => {
      removeEventListener('dragover', over);
      removeEventListener('drop', drop);
      removeEventListener('paste', paste);
    };
  });

  onMount(() =>
    defineShortcuts([
      {
        keys: 'mod+k',
        description: 'Open the prompt',
        group: 'General',
        allowInInput: true,
        run: (e) => (e.preventDefault(), (ui.palette = !ui.palette)),
      },
      {
        keys: '/',
        description: 'Open the prompt',
        group: 'General',
        run: (e) => (e.preventDefault(), (ui.palette = true)),
      },
      {
        keys: ['shift+?', '?'],
        description: 'Show keyboard shortcuts',
        group: 'General',
        display: ['?'],
        run: () => (ui.shortcuts = true),
      },
      { keys: 'n', description: 'New folder', group: 'General', run: () => ui.newFolder() },
      {
        keys: 'mod+z',
        description: 'Undo the last move or trash',
        group: 'General',
        run: () => undoLast(),
      },
      {
        keys: 'g h',
        description: 'Go home (My files)',
        group: 'Places',
        run: () => goto('/files'),
      },
      { keys: 'g r', description: 'Recent', group: 'Places', run: () => goto('/recent') },
      { keys: 'g s', description: 'Shared links', group: 'Places', run: () => goto('/shared') },
      { keys: 'g t', description: 'Trash', group: 'Places', run: () => goto('/trash') },
      {
        keys: '`',
        description: 'Next window (or back to the graph)',
        group: 'Window',
        run: () => wm.cycle(),
      },
    ]),
  );
</script>

<!-- a press on the graph gives it the focus back -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="graph" onpointerdowncapture={() => wm.focusGraph()}>
  <FolderCanvas
    {folder}
    active={wm.focused === null}
    open={focusedItem?.type === 'file' ? focusedItem.id : null}
  />
</div>

{@render children()}
<Windows />

<Island at="tl" id="home" steady>
  <Pod label="Home">
    <a class="brand" href="/files" aria-label="My files, {formatSize(store.usedBytes())} used">
      <LogoMark size={20} />
      <Wordmark />
    </a>
  </Pod>
</Island>

<Island at="tc" id="prompt" steady>
  <Pod label="Search">
    <Prompt here={focusedItem ?? folder} />
  </Pod>
</Island>

<Island at="tr" id="account">
  <Pod label="Places and account">
    <Places />
    {#if store.me?.role === 'admin'}
      <Tool
        icon={Shield}
        label="Admin"
        hint="Users and invites"
        href="/admin"
        side="bottom"
        pressed={page.url.pathname.startsWith('/admin')}
      />
    {/if}
    <Tool
      label={store.me?.name ?? 'Account'}
      hint="Settings, theme, shortcuts"
      side="bottom"
      menu={account}
      onAction={onAccount}
      menuAlign="end"
    >
      {#snippet glyph()}<Avatar name={store.me?.name ?? ''} size="sm" />{/snippet}
    </Tool>
  </Pod>
</Island>

<Stage />
<UploadTray />
<SyncStatus />
<MoveFlyout />
<ShareFlyout />

<style>
  .graph {
    display: contents;
  }
  /* home: the logo and the name, a quiet link (g h from anywhere) */
  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    height: var(--control-tool);
    padding-inline: var(--space-2) var(--space-3);
    border-radius: var(--radius-sm);
    color: var(--color-fg);
    text-decoration: none;
    transition: background-color var(--duration-fast) var(--ease-standard);
  }
  .brand:hover {
    background: var(--color-surface-hover);
  }
  .brand:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: -2px;
  }
  .brand :global(.wordmark) {
    font-size: 1.125rem; /* the wordmark at the island's scale */
  }
  @media (max-width: 640px) {
    .brand :global(.wordmark) {
      display: none;
    }
  }
</style>
