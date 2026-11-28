<script lang="ts">
  import { Clock } from '#lib/icons/index.ts';
  import { Sheet } from '#lib/canvas/index.ts';
  import { EmptyState, Icon } from '#lib/components/index.ts';
  import ItemList from '#lib/app/ItemList.svelte';
  import { dayGroup } from '#lib/app/format.ts';
  import { store } from '#lib/store/index.ts';

  const recent = $derived(store.recent(40));
  const groups = $derived(
    (['Today', 'Yesterday', 'Earlier'] as const)
      .map((label) => ({ label, items: recent.filter((f) => dayGroup(f.updatedAt) === label) }))
      .filter((g) => g.items.length),
  );
</script>

<svelte:head><title>Recent · folio</title></svelte:head>

<Sheet title="Recent">
  {#snippet glyph()}<Icon icon={Clock} size="sm" />{/snippet}
  <div class="page">
    {#each groups as g (g.label)}
      <section>
        <h2>{g.label}</h2>
        <ItemList items={g.items} label={g.label} />
      </section>
    {:else}
      <EmptyState
        title="Nothing yet"
        description="Files you or your share links change show up here."
      />
    {/each}
  </div>
</Sheet>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  h2 {
    margin: 0 0 var(--space-2);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
</style>
