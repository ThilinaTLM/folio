<script lang="ts">
  import { Button, EmptyState } from '#lib/components/index.ts';
  import ResponsesView from '#lib/app/forms/ResponsesView.svelte';
  import { store, type FileItem } from '#lib/mock/index.ts';
  import { Sheet, Trail } from '#lib/canvas/index.ts';
  import { FileIcon } from '#lib/components/index.ts';

  let { file }: { file: FileItem } = $props();
</script>

{#if file?.kind === 'form' && !file.deletedAt}
  <Sheet title="Responses · {file.name}" size="wide">
    {#snippet lead()}<Trail item={file} />{/snippet}
    {#snippet glyph()}<FileIcon kind="form" name={file.name} size={16} />{/snippet}
    {#key file.id}<ResponsesView {file} />{/key}
  </Sheet>
{:else}
  <Sheet title="Form not found">
  <EmptyState title="Form not found" description="It may have been moved or trashed.">
    {#snippet actions()}<Button variant="primary" href="/files">Go to My files</Button>{/snippet}
  </EmptyState>
  </Sheet>
{/if}
