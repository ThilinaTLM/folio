<!--
  The app: a canvas with a window manager. No sidebar, no top bar. The folder graph fills the window; everything
  else opens in floating windows over it (lib/canvas/wm.svelte.ts): several at once, dragged, resized, snapped,
  minimised to the dock. Controls float in islands. Always present: places (tl), the prompt (tc), the account (tr).
  Every URL lands on routes/(app)/[...rest]; this layout opens or focuses its window, and the URL follows the
  focused window (or the folder, when the graph has focus).
-->
<script lang="ts">
  import '#lib/styles/canvas.css';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { onMount, untrack, type Snippet } from 'svelte';
  import { toast } from '@ui-sdk/svelte/toast';
  import Keyboard from '@lucide/svelte/icons/keyboard';
  import LogOut from '@lucide/svelte/icons/log-out';
  import Settings from '@lucide/svelte/icons/settings';
  import Shield from '@lucide/svelte/icons/shield';
  import SunMoon from '@lucide/svelte/icons/sun-moon';
  import { Avatar, type MenuEntry } from '#lib/components/index.ts';
  import { undoTrash } from '#lib/app/actions.ts';
  import MoveDialog from '#lib/app/MoveDialog.svelte';
  import NewFolderDialog from '#lib/app/NewFolderDialog.svelte';
  import ShareDialog from '#lib/app/ShareDialog.svelte';
  import ShortcutsDialog from '#lib/app/ShortcutsDialog.svelte';
  import { defineShortcuts } from '#lib/app/shortcuts.ts';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { store } from '#lib/mock/index.ts';
  import { FolderCanvas, Island, Places, Pod, Prompt, Stage, Tool, Windows, wm } from '#lib/canvas/index.ts';
  import { resolveView, target } from '#lib/canvas/views.ts';
  import { backdrop, toggleTheme } from '#lib/canvas/nav.ts';

  let { children }: { children: Snippet } = $props();

  wm.init(target, (id) => store.hrefOf(store.folder(id) ?? store.root));

  // URL → windows. A file opened from its node grows out of that node.
  $effect(() => {
    const url = page.url;
    untrack(() => {
      const v = resolveView(url.pathname + url.search);
      const node = v?.type === 'window' && v.item ? document.querySelector(`[data-node="${v.item.id}"] .main`) : null;
      const r = node?.getBoundingClientRect();
      wm.sync(url, r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
    });
  });

  const folder = $derived(backdrop());
  const focusedView = $derived(wm.top ? resolveView(wm.top.href) : null);
  const focusedItem = $derived(focusedView?.type === 'window' ? focusedView.item : undefined);

  const account: MenuEntry[] = [
    { type: 'label', label: store.me.name },
    { value: 'settings', label: 'Settings', icon: Settings },
    { value: 'admin', label: 'Admin', icon: Shield },
    { value: 'theme', label: 'Toggle theme', icon: SunMoon },
    { value: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard, shortcut: '?' },
    { type: 'separator' },
    { value: 'sign-out', label: 'Sign out', icon: LogOut },
  ];
  function onAccount(v: string) {
    if (v === 'settings') void goto('/settings');
    else if (v === 'admin') void goto('/admin');
    else if (v === 'theme') toggleTheme();
    else if (v === 'shortcuts') ui.shortcuts = true;
    else toast('Signing out is not wired up in the mock');
  }

  onMount(() =>
    defineShortcuts([
      { keys: 'mod+k', description: 'Open the prompt', group: 'General', allowInInput: true, run: (e) => (e.preventDefault(), (ui.palette = !ui.palette)) },
      { keys: '/', description: 'Open the prompt', group: 'General', run: (e) => (e.preventDefault(), (ui.palette = true)) },
      { keys: 'shift+/', description: 'Show keyboard shortcuts', group: 'General', display: ['?'], run: () => (ui.shortcuts = true) },
      { keys: 'n', description: 'New folder', group: 'General', run: () => ui.newFolder() },
      { keys: 'mod+z', description: 'Undo the last trash', group: 'General', run: () => undoTrash() },
      { keys: 'g h', description: 'Go home (My files)', group: 'Places', run: () => goto('/files') },
      { keys: 'g r', description: 'Recent', group: 'Places', run: () => goto('/recent') },
      { keys: 'g s', description: 'Shared links', group: 'Places', run: () => goto('/shared') },
      { keys: 'g t', description: 'Trash', group: 'Places', run: () => goto('/trash') },
      { keys: 'g a', description: 'Agent setup', group: 'Places', run: () => goto('/settings/agent') },
      { keys: '`', description: 'Next window (or back to the graph)', group: 'Window', run: () => wm.cycle() },
    ]),
  );

</script>

<!-- a press on the graph gives it the focus back -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="graph" onpointerdowncapture={() => wm.focusGraph()}>
  <FolderCanvas {folder} active={wm.focused === null} open={focusedItem?.type === 'file' ? focusedItem.id : null} />
</div>

{@render children()}
<Windows />

<Island at="tl" id="places">
  <Places />
</Island>

<Island at="tc" id="prompt" steady>
  <Prompt here={focusedItem ?? folder} />
</Island>

<Island at="tr" id="account">
  <Pod label="Account">
    <Tool label={store.me.name} hint="Settings, theme, shortcuts" side="left" menu={account} onAction={onAccount} menuAlign="end">
      {#snippet glyph()}<Avatar name={store.me.name} size="sm" />{/snippet}
    </Tool>
  </Pod>
</Island>

<Stage />
<ShortcutsDialog />
<NewFolderDialog />
<MoveDialog />
<ShareDialog />

<style>
  .graph {
    display: contents;
  }
</style>
