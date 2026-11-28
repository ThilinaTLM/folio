<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { EmptyState, SearchInput } from '#lib/components/index.ts';
  import ItemList from '#lib/app/ItemList.svelte';
  import { plural } from '#lib/app/format.ts';
  import { store } from '#lib/mock/index.ts';

  const q = $derived(page.url.searchParams.get('q') ?? '');
  let draft = $state('');
  $effect(() => {
    draft = q;
  });
  const results = $derived(store.search(q));

  function submit(e: SubmitEvent) {
    e.preventDefault();
    void goto(`/search?q=${encodeURIComponent(draft)}`, { replaceState: true });
  }
</script>

<svelte:head><title>{q ? `“${q}”` : 'Search'} · folio</title></svelte:head>

<div class="page">
  <h1>Search</h1>
  <form onsubmit={submit} role="search">
    <SearchInput bind:value={draft} placeholder="Search names and descriptions" label="Search files and folders" />
  </form>
  {#if !q}
    <EmptyState title="Search your files" description="Names and descriptions of every file and folder." />
  {:else if results.length === 0}
    <EmptyState title="No results for “{q}”" description="Check the spelling, or try a shorter word." />
  {:else}
    <p class="count">{plural(results.length, 'result')} for “{q}”</p>
    <ItemList items={results} label="Search results" />
  {/if}
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  h1 {
    margin: 0;
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
  }
  .count {
    margin: 0;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
</style>
