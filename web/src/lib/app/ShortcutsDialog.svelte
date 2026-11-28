<script lang="ts">
  import { Dialog, Kbd } from '#lib/components/index.ts';
  import { shortcutGroups } from './shortcuts.ts';
  import { ui } from './ui.svelte.ts';

  // Read when opened, so it lists whatever the current screen registered.
  const groups = $derived(ui.shortcuts ? shortcutGroups() : []);
</script>

<Dialog bind:open={ui.shortcuts} title="Keyboard shortcuts">
  <div class="groups">
    {#each groups as g (g.group)}
      <section>
        <h3>{g.group}</h3>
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
</Dialog>

<style>
  .groups {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(var(--width-panel), 1fr));
    gap: var(--space-6);
  }
  h3 {
    margin: 0 0 var(--space-2);
    font: var(--type-label);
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
