<script lang="ts">
  import { page } from '$app/state';
  import { Button, EmptyState } from '#lib/components/index.ts';
  import FolderView from '#lib/app/FolderView.svelte';
  import { store } from '#lib/mock/index.ts';
  import FileView from './FileView.svelte';

  const path = $derived('/' + (page.params.path ?? ''));
  const item = $derived(store.resolve(path));
</script>

<svelte:head><title>{item ? item.name || 'My files' : 'Not found'} · folio</title></svelte:head>

{#if item?.type === 'folder'}
  {#key item.id}<FolderView folder={item} />{/key}
{:else if item?.type === 'file'}
  <FileView file={item} />
{:else}
  <EmptyState title="Nothing at {path}" description="It may have been moved or trashed.">
    {#snippet actions()}<Button variant="primary" href="/files">Go to My files</Button>{/snippet}
  </EmptyState>
{/if}
