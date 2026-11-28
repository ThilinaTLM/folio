<!--
  Renders the six island slots over the content. Mount once (routes/canvas/+layout.svelte).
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
    flex-direction: column;
    gap: var(--space-2);
    pointer-events: none;
    max-width: calc(50vw - var(--space-8));
  }
  .slot[data-at^='t'] {
    top: var(--space-4);
  }
  .slot[data-at^='b'] {
    bottom: var(--space-4);
    flex-direction: column-reverse;
  }
  .slot[data-at$='l'] {
    left: var(--space-4);
    align-items: flex-start;
  }
  .slot[data-at$='r'] {
    right: var(--space-4);
    align-items: flex-end;
  }
  .slot[data-at='tl'] {
    flex-direction: row; /* home, then the trail beside it */
  }
  .slot[data-at='br'] {
    flex-direction: row-reverse; /* the dock column in the corner, smaller bars beside it */
    align-items: flex-end;
  }
  .slot[data-at='tc'] {
    left: 50%;
    translate: -50% 0;
    align-items: center;
    max-width: calc(100vw - var(--space-8));
    z-index: var(--z-popover); /* the prompt opens over the other islands */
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
  /* Phones: the prompt takes the top row between home and account; the bottom-right islands stack as rows. */
  @media (max-width: 640px) {
    .slot[data-at='tc'] {
      max-width: calc(100vw - 2 * (var(--space-4) + var(--control-md) + var(--space-3)));
    }
    .slot[data-at='br'] {
      flex-direction: column-reverse;
      align-items: flex-end;
      max-width: calc(100vw - var(--space-8));
    }
  }
</style>
