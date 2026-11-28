<script lang="ts">
  import { page } from '$app/state';
  import { Button, EmptyState } from '#lib/components/index.ts';
  import ResponsesView from '#lib/app/forms/ResponsesView.svelte';
  import { store } from '#lib/mock/index.ts';

  const file = $derived(store.file(page.params.id ?? ''));
</script>

{#if file?.kind === 'form' && !file.deletedAt}
  {#key file.id}<ResponsesView {file} />{/key}
{:else}
  <EmptyState title="Form not found" description="It may have been moved or trashed.">
    {#snippet actions()}<Button variant="primary" href="/files">Go to My files</Button>{/snippet}
  </EmptyState>
{/if}
