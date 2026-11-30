<!-- Recent: files changed lately, by day, as compact rows (right-click or ⋯ for the item's actions). -->
<script lang="ts">
  import { Clock } from '#lib/icons/index.ts';
  import { Row, Rows, Sheet } from '#lib/canvas/index.ts';
  import { EmptyState, Icon } from '#lib/components/index.ts';
  import { itemMenu, runItemAction } from '#lib/app/actions.ts';
  import ItemIcon from '#lib/app/ItemIcon.svelte';
  import { dayGroup, formatDateTime, relativeTime } from '#lib/app/format.ts';
  import { store, type Item } from '#lib/store/index.ts';

  const recent = $derived(store.recent(40));
  const groups = $derived(
    (['Today', 'Yesterday', 'Earlier'] as const)
      .map((label) => ({ label, items: recent.filter((f) => dayGroup(f.updatedAt) === label) }))
      .filter((g) => g.items.length),
  );
  const dir = (item: Item) => store.pathOf(item).replace(/\/[^/]*$/, '') || '/';
</script>

<svelte:head><title>Recent · folio</title></svelte:head>

<Sheet title="Recent" size="wide">
  {#snippet glyph()}<Icon icon={Clock} size="sm" />{/snippet}
  <div class="page">
    {#each groups as g (g.label)}
      <Rows title={g.label} label="Changed {g.label.toLowerCase()}">
        {#each g.items as item (item.id)}
          <Row
            href={store.hrefOf(item)}
            name={item.name}
            meta={dir(item)}
            mono
            aside="{store.actorName(item.updatedBy)} · {relativeTime(item.updatedAt)}"
            title={formatDateTime(item.updatedAt)}
            menu={itemMenu([item])}
            onAction={(v) => runItemAction(v, [item])}
          >
            {#snippet lead()}<ItemIcon {item} size={20} />{/snippet}
          </Row>
        {/each}
      </Rows>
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
    gap: var(--space-4);
  }
</style>
