<script lang="ts">
  import type { TreeNode } from '#lib/folderColors.ts';
  import { kindOf } from '#lib/kinds.ts';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import FolderIcon from './FolderIcon.svelte';
  import Icon from './Icon.svelte';
  import FileIcon from './FileIcon.svelte';
  import {
    Tree,
    TreeGroup,
    type TreeItemData,
    TreeItem,
    TreeItemIndicator,
    TreeItemLabel,
  } from '@ui-sdk/svelte/tree';

  let {
    nodes,
    label = 'Folders',
    current,
    defaultExpanded = [],
  }: {
    nodes: TreeNode[];
    label?: string;
    current?: string | null;
    defaultExpanded?: string[];
  } = $props();

  const items = $derived(toData(nodes));
  function toData(list: TreeNode[]): TreeItemData[] {
    return list.map((n) => ({
      value: n.value,
      label: n.label,
      children: n.children ? toData(n.children) : undefined,
    }));
  }
</script>

{#snippet branch(list: TreeNode[])}
  {#each list as node (node.value)}
    <TreeItem value={node.value}>
      <TreeItemLabel>
        {#if node.children}
          <TreeItemIndicator>
            <Icon icon={ChevronRight} size="sm" />
          </TreeItemIndicator>
          <FolderIcon size={18} color={node.color} emoji={node.emoji} />
        {:else}
          <span class="spacer"></span>
          <FileIcon kind={kindOf(node.label)} name={node.label} size={16} />
        {/if}
        <span class="name">{node.label}</span>
      </TreeItemLabel>
      {#if node.children?.length}
        <TreeGroup>{@render branch(node.children)}</TreeGroup>
      {/if}
    </TreeItem>
  {/each}
{/snippet}

<Tree aria-label={label} {items} {current} {defaultExpanded}>
  {@render branch(nodes)}
</Tree>

<style>
  .spacer {
    width: var(--icon-sm);
    flex: none;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
