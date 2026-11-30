<!--
  Renders the island slots (four corners, and the top centre for the prompt) over the content. Mount once (routes/canvas/+layout.svelte).
  Islands are tabs on the window's edges: flush with the edges they touch (no border, square corners there),
  rounded only on the corners that face the canvas.
-->
<script lang="ts">
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { ui } from '#lib/app/ui.svelte.ts';
  import { slots, stage, type Slot } from './stage.svelte.ts';
  import { wm } from './wm.svelte.ts';

  /** A maximised window owns the viewport: islands step aside; ⌘K still brings the prompt up over it. */
  const away = (slot: Slot) => wm.fullscreen && !(slot === 'tc' && ui.palette);

  const reduced =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const enter = (slot: Slot) => ({
    y: reduced ? 0 : slot[0] === 't' ? -12 : 12,
    duration: reduced ? 0 : 180,
    easing: cubicOut,
  });
  /** br stands in a row: a leaving dock would push the arriving one aside, so it goes at once. */
  const leave = (slot: Slot) => (slot === 'br' ? { duration: 0 } : enter(slot));
</script>

<svelte:window onpointermove={() => stage.wake()} onkeydown={() => stage.wake()} />

{#each slots as slot (slot)}
  <div class="slot" data-at={slot} data-away={away(slot) ? '' : undefined}>
    {#each stage.at(slot) as entry (entry.key)}
      <div
        class="island"
        data-island={entry.id}
        data-quiet={stage.quiet && !entry.steady ? '' : undefined}
        in:fly={enter(slot)}
        out:fly={leave(slot)}
      >
        {@render entry.render()}
      </div>
    {/each}
  </div>
{/each}

<style>
  .slot {
    position: fixed;
    z-index: var(--z-sticky);
    display: flex;
    gap: var(--space-2);
    pointer-events: none;
    max-width: calc(50vw - var(--space-4));
  }
  /* tl and tr stack down their side edge; bl and br run along the bottom edge from the corner. */
  .slot[data-at='tl'],
  .slot[data-at='tr'] {
    top: 0;
    flex-direction: column;
  }
  /* the prompt: a tab hanging from the middle of the top edge */
  .slot[data-at='tc'] {
    top: 0;
    left: 50%;
    translate: -50% 0;
    flex-direction: column;
    align-items: center;
    max-width: calc(100vw - 2 * (var(--control-md) * 4 + var(--space-6)));
    z-index: var(--z-popover); /* the palette opens over the other islands */
  }
  .slot[data-at='bl'],
  .slot[data-at='br'] {
    bottom: 0;
    align-items: flex-end;
  }
  .slot[data-at='tl'],
  .slot[data-at='bl'] {
    left: 0;
  }
  .slot[data-at='tr'],
  .slot[data-at='br'] {
    right: 0;
    align-items: flex-end;
  }
  .slot[data-at='br'] {
    flex-direction: row-reverse;
  }
  .slot[data-at='tl'] {
    align-items: flex-start;
  }
  .slot[data-away] {
    display: none;
  }
  .island {
    pointer-events: auto;
    max-width: 100%;
    transition: opacity var(--duration-slow) var(--ease-standard);
  }
  .island[data-quiet] {
    opacity: 0;
    pointer-events: none;
  }

  /* The edge tabs. Every island touches its slot's run edge; the first one (nearest the corner) touches both. */
  .island > :global(.pod) {
    box-shadow: none;
  }
  [data-at='tl'] .island > :global(.pod),
  [data-at='bl'] .island:first-child > :global(.pod) {
    border-left-width: 0;
    border-top-left-radius: 0;
    border-bottom-left-radius: 0;
  }
  [data-at='tr'] .island > :global(.pod),
  [data-at='br'] .island:first-child > :global(.pod) {
    border-right-width: 0;
    border-top-right-radius: 0;
    border-bottom-right-radius: 0;
  }
  [data-at^='t'] .island:first-child > :global(.pod) {
    border-top-width: 0;
    border-top-left-radius: 0;
    border-top-right-radius: 0;
  }
  [data-at^='b'] .island > :global(.pod) {
    border-bottom-width: 0;
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }

  /* Phones: the bottom islands stack up from the corner instead of running along the edge. */
  @media (max-width: 640px) {
    .slot[data-at='tc'] {
      max-width: calc(100vw - 2 * (var(--control-md) + var(--space-4)));
    }
    .slot[data-at='bl'],
    .slot[data-at='br'] {
      flex-direction: column-reverse;
      max-width: calc(100vw - var(--space-8));
    }
    .slot[data-at='bl'] {
      align-items: flex-start;
    }
    [data-at='bl'] .island > :global(.pod) {
      border-left-width: 0;
      border-top-left-radius: 0;
      border-bottom-left-radius: 0;
    }
    [data-at='br'] .island > :global(.pod) {
      border-right-width: 0;
      border-top-right-radius: 0;
      border-bottom-right-radius: 0;
    }
    [data-at^='b'] .island:not(:first-child) > :global(.pod) {
      border-bottom-width: 1px;
      border-bottom-right-radius: var(--radius);
      border-bottom-left-radius: var(--radius);
    }
    [data-at='bl'] .island:not(:first-child) > :global(.pod) {
      border-bottom-left-radius: 0;
    }
    [data-at='br'] .island:not(:first-child) > :global(.pod) {
      border-bottom-right-radius: 0;
    }
  }
</style>
