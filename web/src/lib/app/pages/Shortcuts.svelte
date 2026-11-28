<!-- Keyboard shortcuts, as a window: lists whatever the screens behind it registered (`?` opens it). -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Keyboard } from '#lib/icons/index.ts';
  import { Sheet } from '#lib/canvas/index.ts';
  import { Icon, Kbd } from '#lib/components/index.ts';
  import { shortcutGroups } from '#lib/app/shortcuts.ts';

  // Read once the screens behind (mounted after this window on a direct load) have registered theirs.
  let groups = $state(read());
  onMount(() => void queueMicrotask(() => (groups = read())));

  /** The same action on two keys (`⌘K` and `/`) is registered twice: show it once with both keys. */
  function read() {
    return shortcutGroups().map(({ group, entries }) => {
      const merged = new Map<string, string[]>();
      for (const e of entries)
        merged.set(e.description, [...(merged.get(e.description) ?? []), ...e.keys]);
      return {
        group,
        entries: [...merged].map(([description, keys]) => ({
          description,
          keys: [...new Set(keys)],
        })),
      };
    });
  }
</script>

<svelte:head><title>Keyboard shortcuts · folio</title></svelte:head>

<Sheet title="Keyboard shortcuts">
  {#snippet glyph()}<Icon icon={Keyboard} size="sm" />{/snippet}
  <div class="groups">
    {#each groups as g (g.group)}
      <section>
        <h2>{g.group}</h2>
        <dl>
          {#each g.entries as e (e.description)}
            <dt>{e.description}</dt>
            <dd>
              {#each e.keys as k, i (k)}{#if i}<span class="or">or</span>{/if}<Kbd>{k}</Kbd>{/each}
            </dd>
          {/each}
        </dl>
      </section>
    {/each}
  </div>
</Sheet>

<style>
  .groups {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  h2 {
    margin: 0 0 var(--space-2);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  dl {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: var(--space-2);
    margin: 0;
    font: var(--type-ui);
  }
  dt {
    color: var(--color-fg-muted);
  }
  dd {
    display: flex;
    gap: var(--space-1);
    align-items: center;
    justify-content: flex-end;
    margin: 0;
  }
  .or {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
</style>
