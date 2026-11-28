<!-- Floating bar shown while items are selected: count, Move, Share, Download, Trash, clear. -->
<script lang="ts">
  import ArrowRightLeft from '@lucide/svelte/icons/arrow-right-left';
  import Download from '@lucide/svelte/icons/download';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import { Button, IconButton } from '#lib/components/index.ts';
  import type { Item } from '#lib/mock/index.ts';
  import { download, trashItems } from './actions.ts';
  import { ui } from './ui.svelte.ts';

  let { items, onclear }: { items: Item[]; onclear: () => void } = $props();
</script>

<div class="bar" role="toolbar" aria-label="Selection actions">
  <IconButton icon={X} label="Clear selection" size="sm" onclick={onclear} />
  <span class="count" aria-live="polite">{items.length} selected</span>
  <span class="actions">
    <Button size="sm" variant="ghost" icon={ArrowRightLeft} onclick={() => ui.moveItems(items)}>Move</Button>
    <Button size="sm" variant="ghost" icon={Share2} disabled={items.length !== 1} onclick={() => ui.shareItem(items[0])}>Share</Button>
    <Button size="sm" variant="ghost" icon={Download} onclick={() => download(items)}>Download</Button>
    <Button size="sm" variant="danger" icon={Trash2} onclick={() => trashItems(items)}>Trash</Button>
  </span>
</div>

<style>
  .bar {
    position: sticky;
    bottom: var(--space-6);
    z-index: var(--z-sticky);
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: fit-content;
    margin: var(--space-6) auto 0;
    padding: var(--space-1) var(--space-2) var(--space-1) var(--space-1);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg);
  }
  .count {
    padding-inline: var(--space-1) var(--space-3);
    font: var(--type-label);
  }
  .actions {
    display: flex;
    gap: var(--space-1);
  }
</style>
