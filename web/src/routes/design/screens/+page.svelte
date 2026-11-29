<script lang="ts">
  import { Button } from '#lib/components/index.ts';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Scene from '#lib/design/Scene.svelte';
  import { screenGroups } from '#lib/design/screens.ts';

  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
</script>

<PageHeader
  title="Screens"
  lead="Every screen and state of the app, live: each frame is the real app on fixture data, driven into one state (a menu open, the palette up, a window in edit mode). Nothing in a frame reaches the server or is saved, and you can use it like the app."
>
  <nav class="jump" aria-label="Screen groups">
    {#each screenGroups as g (g.title)}
      <Button variant="ghost" size="sm" href="#{slug(g.title)}">{g.title}</Button>
    {/each}
  </nav>
</PageHeader>

{#each screenGroups as g (g.title)}
  <section class="group" id={slug(g.title)}>
    <header>
      <h2>{g.title}</h2>
      {#if g.note}<p>{g.note}</p>{/if}
    </header>
    <div class="scenes" data-cols={g.cols ?? 1}>
      {#each g.scenes as s (s.title)}
        <Scene {...s} id={slug(s.title)} />
      {/each}
    </div>
  </section>
{/each}

<style>
  .jump {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin-top: var(--space-3);
    margin-inline-start: calc(var(--space-2) * -1);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    scroll-margin-top: calc(var(--control-md) + var(--space-8));
  }
  .group h2 {
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
  }
  .group header p {
    max-width: var(--width-reading);
    color: var(--color-fg-muted);
  }
  .group header {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding-bottom: var(--space-3);
    border-bottom: 1px solid var(--color-border);
  }
  .scenes {
    display: grid;
    gap: var(--space-8) var(--space-6);
  }
  .scenes[data-cols='2'] {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--width-form)), 1fr));
  }
</style>
