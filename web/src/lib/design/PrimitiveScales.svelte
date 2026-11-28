<script lang="ts">
  import { onMount } from 'svelte';
  import { resolveColor, toHex } from './color';
  import { groupBy, primitiveTokens } from '#lib/tokens.ts';

  const groups = groupBy(primitiveTokens);
  let root: HTMLElement;
  let hexes = $state<Record<string, string>>({});

  onMount(() => {
    const out: Record<string, string> = {};
    for (const token of primitiveTokens)
      out[token.name] = toHex(resolveColor(root, token.name).rgba);
    hexes = out;
  });
</script>

<div bind:this={root} class="scales">
  {#each groups as { group, tokens: list } (group)}
    <div class="scale">
      <h3>{group}</h3>
      <ul role="list">
        {#each list as token (token.name)}
          <li title="{token.name}: {hexes[token.name] ?? ''}">
            <span class="chip" style:background="var({token.name})"></span>
            <code>{token.name.replace(/^--/, '')}</code>
            <span class="hex">{hexes[token.name] ?? ''}</span>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</div>

<style>
  .scales {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }
  h3 {
    margin-bottom: var(--space-2);
    font: var(--type-ui);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(
      auto-fill,
      minmax(6.5rem, 1fr)
    ); /* swatch tile geometry of this docs page */
    gap: var(--space-2);
    padding: 0;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: 1px; /* hairline between swatches */
    min-width: 0;
  }
  .chip {
    height: var(--space-3);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius);
  }
  code {
    font: var(--type-caption);
  }
  .hex {
    font: var(--type-code);
    color: var(--color-fg-muted);
  }
</style>
