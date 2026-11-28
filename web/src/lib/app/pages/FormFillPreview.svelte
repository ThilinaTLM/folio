<!-- Demo of the guest fill-in page inside the app, for review before the share view (/s/:token) wires it. -->
<script lang="ts">
  import { Banner, Button, EmptyState } from '#lib/components/index.ts';
  import { FormFill } from '#lib/app/forms/index.ts';
  import { store, type FileItem } from '#lib/mock/index.ts';
  import { Sheet, Trail } from '#lib/canvas/index.ts';
  import { FileIcon } from '#lib/components/index.ts';

  let { file }: { file: FileItem } = $props();
  const text = $derived(file ? (store.content(file.id) ?? '') : '');
</script>

<svelte:head><title>{file?.name ?? 'Form'} · fill in · folio</title></svelte:head>

{#if file?.kind === 'form'}
  <Sheet title="Guest view · {file.name}">
  {#snippet lead()}<Trail item={file} />{/snippet}
  {#snippet glyph()}<FileIcon kind="form" name={file.name} size={16} />{/snippet}
  <div class="demo">
    <Banner tone="info" title="Guest view preview">
      This is what people see through a share link.
      {#snippet action()}<Button size="sm" href="/forms/{file.id}/edit">Edit form</Button>{/snippet}
    </Banner>
    {#key file.version}
      <FormFill form={text} state={file.state} onSubmit={(answers) => void store.submitResponse(file.id, answers)} />
    {/key}
  </div>
  </Sheet>
{:else}
  <Sheet title="Form not found">
  <EmptyState title="Form not found" description="It may have been moved or trashed.">
    {#snippet actions()}<Button variant="primary" href="/files">Go to My files</Button>{/snippet}
  </EmptyState>
  </Sheet>
{/if}

<style>
  .demo {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    padding-block-end: var(--space-12);
  }
</style>
