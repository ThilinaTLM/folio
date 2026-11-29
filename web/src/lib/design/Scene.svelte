<!--
  A live screen: the real app in a frame, on fixture data (lib/design/showcase), driven into one state by `steps`.
  The frame keeps its own viewport (`width` × `height`) and is scaled to the column, so the layout is the real one.
  Nothing in it reaches the server and nothing is saved; it is fully interactive.
-->
<script lang="ts">
  import type { Step } from '#lib/design/showcase/scene.ts';

  let {
    title,
    note,
    src,
    steps = [],
    signedOut = false,
    width = 1280,
    height = 800,
    parts = [],
    id,
  }: {
    title: string;
    note?: string;
    /** An app URL: `/files/projects/acme`, `/trash`, `/s/<token>`, `/login`. */
    src: string;
    steps?: Step[];
    /** Nobody is signed in (the sign-in page). */
    signedOut?: boolean;
    /** The frame's own viewport, in CSS px. */
    width?: number;
    height?: number;
    /** The kit components this screen is built from (names in lib/components and lib/canvas). */
    parts?: string[];
    id?: string;
  } = $props();

  let box = $state<HTMLElement>();
  let boxWidth = $state(0);
  let run = $state(0);
  const scale = $derived(boxWidth ? Math.min(1, boxWidth / width) : 1);
  const name = $derived(`folio-showcase ${JSON.stringify({ steps, signedOut })}`);
</script>

<figure class="scene" {id}>
  <figcaption>
    <span class="title">{title}</span>
    {#if note}<span class="note">{note}</span>{/if}
    {#if parts.length}
      <span class="parts">
        {#each parts as p (p)}<code>{p}</code>{/each}
      </span>
    {/if}
    <button type="button" class="replay" onclick={() => run++}>Replay</button>
  </figcaption>
  <div
    class="viewport"
    bind:this={box}
    bind:clientWidth={boxWidth}
    style:height="{height * scale}px"
  >
    {#key run}
      <iframe
        title="{title} (live)"
        {name}
        {src}
        loading="lazy"
        style:width="{width}px"
        style:height="{height}px"
        style:scale
      ></iframe>
    {/key}
  </div>
</figure>

<style>
  .scene {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    min-width: 0;
    scroll-margin-top: calc(var(--control-md) + var(--space-8));
  }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-1) var(--space-3);
  }
  .title {
    font: var(--type-label);
  }
  .note {
    flex-basis: 100%;
    order: 3;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .parts {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }
  .parts code {
    padding-inline: var(--space-1);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-sm);
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  .replay {
    margin-inline-start: auto;
    padding: 0 var(--space-2);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    border-radius: var(--radius-sm);
  }
  .replay:hover {
    color: var(--color-fg);
    background: var(--color-surface-hover);
  }
  .viewport {
    position: relative;
    overflow: hidden;
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-bg);
    box-shadow: var(--shadow-sm);
  }
  iframe {
    position: absolute;
    inset: 0 auto auto 0;
    border: 0;
    transform-origin: 0 0;
  }
</style>
