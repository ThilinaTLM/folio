<!-- Sidebar folder tree: folders only, links, children rendered when a branch is expanded. -->
<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { Tree, TreeGroup, TreeItem, TreeItemIndicator, TreeItemLabel, type TreeItemData } from '@ui-sdk/svelte/tree';
  import { FolderIcon, Icon } from '#lib/components/index.ts';
  import { store, type Folder } from '#lib/mock/index.ts';
  import { dragLeave, dragOver, drop } from './dnd.svelte.ts';

  let { current = null }: { current?: string | null } = $props();

  const subfolders = (id: string): Folder[] =>
    store.children(id).filter((c): c is Folder => c.type === 'folder').sort((a, b) => a.name.localeCompare(b.name));

  function toData(parentId: string): TreeItemData[] {
    return subfolders(parentId).map((f) => {
      const kids = toData(f.id);
      return { value: f.id, label: f.name, children: kids.length ? kids : undefined };
    });
  }
  const data = $derived(toData(store.rootId));

  let expanded = $state<string[]>([]);
  // Keep the current folder's ancestors open.
  $effect(() => {
    const cur = current ? store.folder(current) : undefined;
    if (!cur) return;
    const need = store.ancestors(cur).filter((f) => f.id !== cur.id && f.id !== store.rootId).map((f) => f.id);
    const missing = need.filter((id) => !expanded.includes(id));
    if (missing.length) expanded = [...expanded, ...missing];
  });
</script>

{#snippet branch(list: Folder[])}
  {#each list as folder (folder.id)}
    {@const kids = subfolders(folder.id)}
    {#snippet link({ props }: { props: Record<string, unknown> })}
      <a
        {...props}
        href={store.hrefOf(folder)}
        ondragover={(e) => dragOver(e, folder)}
        ondragleave={() => dragLeave(folder)}
        ondrop={(e) => drop(e, folder)}
      >
        {#if kids.length}
          <TreeItemIndicator><Icon icon={ChevronRight} size="sm" /></TreeItemIndicator>
        {:else}
          <span class="spacer"></span>
        {/if}
        <FolderIcon size={16} color={folder.color} emoji={folder.icon} />
        <span class="name">{folder.name}</span>
      </a>
    {/snippet}
    <TreeItem value={folder.id}>
      <TreeItemLabel render={link} />
      {#if kids.length && expanded.includes(folder.id)}
        <TreeGroup>{@render branch(kids)}</TreeGroup>
      {/if}
    </TreeItem>
  {/each}
{/snippet}

<Tree aria-label="Folders" items={data} mode="none" current={current ?? undefined} bind:expanded>
  {@render branch(subfolders(store.rootId))}
</Tree>

<style>
  a {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    /* Indent by level (the shared tree-label rule is overridden by the row primitive when rendered as a link). */
    padding-inline-start: calc(var(--space-2) + (var(--tree-level, 1) - 1) * var(--space-4));
    color: inherit;
    text-decoration: none;
  }
  .spacer {
    flex: none;
    width: var(--icon-sm);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
