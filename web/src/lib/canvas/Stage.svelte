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

  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const enter = (slot: Slot) => ({ y: reduced ? 0 : slot[0] === 't' ? -12 : 12, duration: reduced ? 0 : 180, easing: cubicOut });
</script>

<svelte:window onpointermove={() => stage.wake()} onkeydown={() => stage.wake()} />

{#each slots as slot (slot)}
  <div class="slot" data-at={slot} data-away={away(slot) ? '' : undefined}>
    {#each stage.at(slot) as entry (entry.key)}
      <div class="island" data-island={entry.id} data-quiet={stage.quiet && !entry.steady ? '' : undefined} transition:fly={enter(slot)}>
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
  .slot[data-at$='c'] {
    left: 50%;
    translate: -50% 0;
    align-items: center;
    max-width: calc(100vw - var(--space-8));
  }
  .slot[data-at='tc'] {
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
  /* Phones: the prompt takes the top row between home and account; corner islands rise above the dock. */
  @media (max-width: 640px) {
    .slot[data-at='tc'] {
      max-width: calc(100vw - 2 * (var(--space-4) + var(--control-md) + var(--space-3)));
    }
    .slot[data-at='bl'],
    .slot[data-at='br'] {
      bottom: calc(var(--space-4) + var(--control-md) + var(--space-2) * 2 + var(--space-2));
    }
    .island[data-island='trail'] {
      display: none; /* the prompt already names the file */
    }
  }
</style>
