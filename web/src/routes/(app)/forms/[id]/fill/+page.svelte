<!-- Demo of the guest fill-in page inside the app, for review before the share view (/s/:token) wires it. -->
<script lang="ts">
  import { page } from '$app/state';
  import { Banner, Button, EmptyState } from '#lib/components/index.ts';
  import { FormFill } from '#lib/app/forms/index.ts';
  import { store } from '#lib/mock/index.ts';

  const file = $derived(store.file(page.params.id ?? ''));
  const text = $derived(file ? (store.content(file.id) ?? '') : '');
</script>

<svelte:head><title>{file?.name ?? 'Form'} · fill in · folio</title></svelte:head>

{#if file?.kind === 'form'}
  <div class="demo">
    <Banner tone="info" title="Guest view preview">
      This is what people see through a share link.
      {#snippet action()}<Button size="sm" href="/forms/{file.id}/edit">Edit form</Button>{/snippet}
    </Banner>
    {#key file.version}
      <FormFill form={text} state={file.state} onSubmit={(answers) => void store.submitResponse(file.id, answers)} />
    {/key}
  </div>
{:else}
  <EmptyState title="Form not found" description="It may have been moved or trashed.">
    {#snippet actions()}<Button variant="primary" href="/files">Go to My files</Button>{/snippet}
  </EmptyState>
{/if}

<style>
  .demo {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    padding-block-end: var(--space-12);
  }
</style>
