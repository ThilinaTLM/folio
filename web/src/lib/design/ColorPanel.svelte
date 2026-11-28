<script lang="ts">
  import { onMount } from 'svelte';
  import { contrast, resolveColor, toHex, wcagLevel } from './color';
  import { groupBy, type Token } from '#lib/tokens.ts';

  let {
    scheme,
    tokens,
    /** Show the contrast ratio against --color-bg for these tokens. */
    contrastFor = () => false,
    pairs = [],
  }: {
    scheme: 'light' | 'dark';
    tokens: Token[];
    contrastFor?: (token: Token) => boolean;
    /** [foreground, background] token names whose contrast is listed under "On-color pairs". */
    pairs?: [string, string][];
  } = $props();

  type Resolved = { hex: string; css: string; ratio?: number };
  let root: HTMLElement;
  let resolved = $state<Record<string, Resolved>>({});
  let pairRatios = $state<number[]>([]);

  onMount(() => {
    const bg = resolveColor(root, '--color-bg').rgba;
    const out: Record<string, Resolved> = {};
    for (const token of tokens) {
      const { css, rgba } = resolveColor(root, token.name);
      out[token.name] = {
        hex: toHex(rgba),
        css,
        ratio: contrastFor(token) ? contrast(rgba, bg) : undefined,
      };
    }
    resolved = out;
    pairRatios = pairs.map(([fg, bgToken]) =>
      contrast(resolveColor(root, fg).rgba, resolveColor(root, bgToken).rgba),
    );
  });

  const groups = $derived(groupBy(tokens));
</script>

<div class="panel" data-color-scheme={scheme} bind:this={root}>
  <h3 class="panel-title">{scheme === 'light' ? 'Light' : 'Dark'}</h3>
  {#each groups as { group, tokens: list } (group)}
    <h4>{group.replace(/^Color: /, '')}</h4>
    <ul role="list">
      {#each list as token (token.name)}
        {@const r = resolved[token.name]}
        <li>
          <span class="chip" style:background="var({token.name})"></span>
          <span class="meta">
            <code class="name">{token.name}</code>
            <span class="value">{r?.hex ?? ''}</span>
            <span class="desc">{token.description}</span>
          </span>
          {#if r?.ratio !== undefined}
            {@const level = wcagLevel(r.ratio)}
            <span
              class="ratio"
              data-level={level === 'fail' ? 'fail' : 'pass'}
              title="Contrast vs --color-bg"
            >
              {r.ratio.toFixed(2)} · {level}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/each}
  {#if pairs.length}
    <h4>On-color pairs (text 4.5:1)</h4>
    <ul role="list">
      {#each pairs as [fg, bgToken], i (fg + bgToken)}
        <li>
          <span class="chip pair" style:background="var({bgToken})" style:color="var({fg})">Aa</span
          >
          <span class="meta">
            <code class="name">{fg}</code>
            <span class="desc">on {bgToken}</span>
          </span>
          {#if pairRatios[i] !== undefined}
            {@const level = wcagLevel(pairRatios[i])}
            <span class="ratio" data-level={level === 'fail' ? 'fail' : 'pass'}>
              {pairRatios[i].toFixed(2)} · {level}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .chip.pair {
    display: grid;
    place-items: center;
    font: var(--type-label);
  }
  .panel {
    padding: var(--space-4);
    background: var(--color-bg);
    color: var(--color-fg);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-lg);
    min-width: 0;
  }
  .panel-title {
    font: var(--type-body);
    margin-bottom: var(--space-2);
  }
  h4 {
    margin: var(--space-4) 0 var(--space-2);
    font: var(--type-caption);
    text-transform: uppercase;
    color: var(--color-fg-subtle);
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: 0;
  }
  li {
    display: grid;
    grid-template-columns: var(--space-3) minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-3);
  }
  .chip {
    height: var(--space-8);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
  }
  .meta {
    display: grid;
    min-width: 0;
  }
  .name {
    font: var(--type-ui);
    overflow-wrap: anywhere;
  }
  .value {
    font: var(--type-code);
    color: var(--color-fg-muted);
  }
  .desc {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .ratio {
    padding-inline: var(--space-2);
    border-radius: var(--radius-full);
    font: var(--type-caption);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .ratio[data-level='pass'] {
    background: var(--color-success-subtle);
    color: var(--color-success);
  }
  .ratio[data-level='fail'] {
    background: var(--color-danger-subtle);
    color: var(--color-danger);
  }
</style>
