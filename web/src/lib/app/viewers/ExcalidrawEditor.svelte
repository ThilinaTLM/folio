<!--
  Excalidraw view + edit. A pure wrapper: `value` is the scene JSON (two-way), `onchange` fires with the
  new JSON after each edit, `editing` switches view mode off. The React island (React, ReactDOM,
  Excalidraw) is lazy-loaded when this component mounts, so only excalidraw files pay for it.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Spinner } from '#lib/components/index.ts';
  import { parseScene } from './excalidraw/scene.ts';
  import type { Island } from './excalidraw/island.ts';
  import { scheme } from '#lib/app/theme.svelte.ts';

  let {
    value = $bindable(''),
    editing = false,
    onchange,
  }: {
    value?: string;
    editing?: boolean;
    onchange?: (value: string) => void;
  } = $props();

  let host = $state<HTMLDivElement>();
  let island: Island | undefined;
  let status = $state<'loading' | 'ready' | 'failed'>('loading');
  let known = ''; // the JSON the island currently shows; our own echoes equal it
  const parsed = $derived(parseScene(value));

  onMount(() => {
    let dead = false;
    const p = parseScene(value);
    if (!p.ok) return;
    import('./excalidraw/island.ts')
      .then((m) => {
        if (dead) return;
        island = m.mount(host!, {
          scene: p.scene,
          readonly: !editing,
          dark: scheme.dark,
          onchange: (json) => {
            known = json;
            value = json;
            onchange?.(json);
          },
        });
        known = value;
        status = 'ready';
      })
      .catch(() => (status = 'failed'));
    return () => {
      dead = true;
      island?.unmount();
      island = undefined;
    };
  });

  // Follows Folio's light / dark scheme live.
  $effect(() => {
    const dark = scheme.dark;
    island?.setOptions({ dark });
  });
  $effect(() => {
    const e = editing;
    island?.setOptions({ readonly: !e });
  });
  // An outside change (reload, another file) replaces the scene; echoes of our own edits are ignored.
  $effect(() => {
    const v = value;
    const p = parsed;
    if (island && p.ok && v !== known) {
      known = v;
      island.setScene(p.scene);
    }
  });
</script>

{#if !parsed.ok}
  <div class="problem" role="alert">
    <strong>Can't open this scene.</strong>
    <p>{parsed.error}</p>
    <pre>{value.slice(0, 2000)}</pre>
  </div>
{:else}
  <div class="frame" data-fill-window data-editing={editing ? '' : undefined}>
    <div
      class="host"
      bind:this={host}
      aria-label={editing ? 'Excalidraw editor' : 'Excalidraw drawing'}
    ></div>
    {#if status === 'loading'}<div class="over"><Spinner /> Loading Excalidraw…</div>{/if}
    {#if status === 'failed'}<div class="over" role="alert">Excalidraw failed to load.</div>{/if}
  </div>
{/if}

<style>
  .frame {
    position: relative;
    height: 70dvh; /* outside a window; a window's body overrides it to fill */
    min-height: 16rem;
    background: var(--color-surface);
    overflow: hidden;
  }
  /* the canvas is transparent (island.ts): Folio's surface is the paper, in light and dark */
  .host :global(.excalidraw),
  .host :global(.excalidraw.theme--dark) {
    --color-surface-lowest: var(--color-surface);
    background: var(--color-surface);
  }
  .host {
    position: absolute;
    inset: 0;
  }
  .over {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    background: var(--color-surface);
    color: var(--color-fg-muted);
    font: var(--type-ui);
  }
  .problem {
    padding: var(--space-4);
    background: var(--color-danger-subtle);
    border: 1px solid var(--color-danger);
    border-radius: var(--radius);
    color: var(--color-fg);
  }
  .problem pre {
    max-height: 12rem;
    overflow: auto;
    font: var(--type-code);
  }
</style>
