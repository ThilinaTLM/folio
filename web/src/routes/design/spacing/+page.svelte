<script lang="ts">
  import { onMount } from 'svelte';
  import { Button, Tag } from '#lib/components/index.ts';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Section from '#lib/design/Section.svelte';
  import { readValues, semanticTokens, withPrefix } from '#lib/tokens.ts';

  const space = withPrefix(semanticTokens, '--space-');
  const radii = withPrefix(semanticTokens, '--radius-');
  const shadows = withPrefix(semanticTokens, '--shadow-');
  const durations = withPrefix(semanticTokens, '--duration-');
  const easings = withPrefix(semanticTokens, '--ease-');
  const controls = withPrefix(semanticTokens, '--control-');
  const icons = withPrefix(semanticTokens, '--icon-');
  const widths = withPrefix(semanticTokens, '--width-', '--sidebar-width');
  const layers = withPrefix(semanticTokens, '--z-');

  let values = $state<Record<string, string>>({});
  onMount(
    () =>
      (values = readValues([
        ...space,
        ...radii,
        ...shadows,
        ...durations,
        ...easings,
        ...controls,
        ...icons,
        ...widths,
        ...layers,
      ])),
  );
</script>

<PageHeader
  title="Spacing & motion"
  lead="A small, fixed set: seven spacing steps, three radii, four shadows, two control sizes, two icon sizes. One way to do each thing."
/>

<Section
  title="Space"
  description="A 4px grid with seven steps. Pick the step by what it does, not by how much room you want."
>
  <ul class="bars" role="list">
    {#each space as token (token.name)}
      <li>
        <code>{token.name}</code>
        <span class="bar" style:width="var({token.name})"></span>
        <span class="val">{values[token.name] ?? ''}</span>
        <span class="desc">{token.description}</span>
      </li>
    {/each}
  </ul>
</Section>

<Section
  title="Radius"
  description="Three radii plus --radius-full. They nest: an inner radius is the outer radius minus the padding between them."
>
  <ul class="tiles" role="list">
    {#each radii as token (token.name)}
      <li>
        <span class="tile" style:border-radius="var({token.name})"></span>
        <code>{token.name}</code>
        <span class="val">{values[token.name] ?? ''}</span>
        <span class="desc">{token.description}</span>
      </li>
    {/each}
  </ul>
</Section>

<Section
  title="Nesting radii"
  description="A card (14) with 4px padding holds a row (10); the row with 4px padding holds a tag (6). Each corner stays parallel to the one around it, so the gap looks even all the way round."
>
  <div class="nests">
    <figure class="nest-fig">
      <div class="demo-card">
        <div class="demo-row">
          <Tag>tag</Tag>
          <span>row</span>
        </div>
      </div>
      <figcaption>
        <strong>Right</strong>
        <span class="formula">card 14 − 4 = row 10 − 4 = tag <b>6</b></span>
        <span class="desc">radius-lg, space-1, radius-md, space-1, radius-sm.</span>
      </figcaption>
    </figure>
    <figure class="nest-fig">
      <div class="demo-card">
        <div class="demo-row wrong">
          <Tag>tag</Tag>
          <span>row</span>
        </div>
      </div>
      <figcaption>
        <strong>Same radius twice</strong>
        <span class="formula">14 inside 14: the gap pinches at the corners</span>
        <span class="desc">What it looks like when you skip the rule.</span>
      </figcaption>
    </figure>
  </div>
</Section>

<Section
  title="Elevation: the paper edge"
  description="Raised things sit on a hard 1–3px edge, not a blurry glow. Menus, dialogs and toasts add one soft shadow below that. Solid buttons get a bevel that goes away when pressed."
>
  <ul class="tiles" role="list">
    {#each shadows as token (token.name)}
      <li>
        <span
          class="tile card"
          class:pressed={token.name === '--shadow-press'}
          style:box-shadow="var({token.name})"
        ></span>
        <code>{token.name}</code>
        <span class="desc">{token.description}</span>
      </li>
    {/each}
  </ul>
</Section>

<Section
  title="Motion"
  description="Hover a row to play it. Reduced-motion users get instant transitions. The spring is for things you press or toggle, not for page content."
>
  <div class="press-demo">
    <Button variant="primary">Press and release me</Button>
    <Button>Secondary</Button>
    <span class="desc">Down 1px and the edge goes away on press, back with --ease-spring.</span>
  </div>
  <ul class="motion" role="list">
    {#each durations as token (token.name)}
      <li class="motion-row">
        <code>{token.name}</code>
        <span class="val">{values[token.name] ?? ''}</span>
        <span class="track"
          ><span class="dot" style:transition-duration="var({token.name})"></span></span
        >
        <span class="desc">{token.description}</span>
      </li>
    {/each}
  </ul>
  <ul class="motion" role="list">
    {#each easings as token (token.name)}
      <li class="motion-row">
        <code>{token.name}</code>
        <span class="val">{values[token.name] ?? ''}</span>
        <span class="track"
          ><span
            class="dot"
            style:transition-duration="var(--duration-slow)"
            style:transition-timing-function="var({token.name})"
          ></span></span
        >
        <span class="desc">{token.description}</span>
      </li>
    {/each}
  </ul>
</Section>

<Section
  title="Controls and icons"
  description="Two control heights and two icon sizes. 36 is the default and also the list row height; 28 is for dense places."
>
  <div class="two">
    <ul class="bars sizes" role="list">
      {#each controls as token (token.name)}
        <li>
          <code>{token.name}</code>
          <span class="val">{values[token.name] ?? ''}</span>
          <span class="bar tall wide" style:height="var({token.name})"></span>
          <span class="desc">{token.description}</span>
        </li>
      {/each}
      {#each icons as token (token.name)}
        <li>
          <code>{token.name}</code>
          <span class="val">{values[token.name] ?? ''}</span>
          <span class="bar tall" style:height="var({token.name})" style:width="var({token.name})"
          ></span>
          <span class="desc">{token.description}</span>
        </li>
      {/each}
    </ul>
    <ul class="bars sizes meta" role="list">
      {#each layers as token (token.name)}
        <li>
          <code>{token.name}</code>
          <span class="val">{values[token.name] ?? ''}</span>
          <span class="desc">{token.description}</span>
        </li>
      {/each}
    </ul>
  </div>
</Section>

<Section
  title="Layout widths"
  description="Every width in the app is one of these. Bars are drawn at the real width (capped to the page); if a panel was 22rem it becomes --width-panel. Only intrinsic geometry (switch track, kbd, chart columns) stays raw, with a comment."
>
  <ul class="widths" role="list">
    {#each widths as token (token.name)}
      <li>
        <code>{token.name}</code>
        <span class="val">{values[token.name] ?? ''}</span>
        <span class="wbar" style:width="min(var({token.name}), 100%)"></span>
        <span class="desc">{token.description}</span>
      </li>
    {/each}
  </ul>
</Section>

<style>
  /* Layout of this documentation page: label columns and demo tiles are page geometry, not product widths. */
  code {
    font: var(--type-ui);
  }
  .val {
    font: var(--type-code);
    font-variant-numeric: tabular-nums;
    color: var(--color-fg-muted);
  }
  .desc {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .bars {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: 0;
  }
  .bars li {
    display: grid;
    grid-template-columns: 9rem 8rem 4rem 1fr;
    align-items: center;
    column-gap: var(--space-3);
  }
  .bars.sizes li {
    grid-template-columns: 9rem 4rem 6rem 1fr;
    min-height: var(--control-sm);
  }
  .bars.meta li {
    grid-template-columns: 9rem 4rem 1fr;
  }
  .widths {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: 0;
  }
  .widths li {
    display: grid;
    grid-template-columns: 9rem 4rem minmax(0, 1fr);
    align-items: center;
    column-gap: var(--space-3);
    row-gap: var(--space-1);
  }
  .widths .wbar {
    grid-column: 3;
    height: var(--space-3);
    background: var(--color-accent-subtle);
    border: 1px solid var(--color-accent);
    border-radius: var(--radius-sm);
  }
  .widths .desc {
    grid-column: 3;
    grid-row: 1;
  }
  .bar {
    height: var(--space-3);
    background: var(--color-accent);
    border-radius: var(--radius-sm);
  }
  .bar.tall.wide {
    width: 100%;
  }
  .bar.tall {
    width: var(--space-8);
    background: var(--color-accent-subtle);
    border: 1px solid var(--color-accent);
    border-radius: var(--radius-sm);
  }

  .tiles {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-6);
    padding: 0;
  }
  .tiles li {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    width: 9rem;
  }
  .tile {
    width: 6rem;
    height: 6rem;
    margin-bottom: var(--space-2);
    background: var(--color-accent-subtle);
    border: 1px solid var(--color-accent);
  }
  .tile.card {
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .tile.pressed {
    background: var(--color-accent);
    border-color: transparent;
  }

  /* Nesting radii demo: real nesting, radii come from the tokens */
  .nests {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-form), 1fr));
    gap: var(--space-6);
  }
  .nest-fig {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .demo-card {
    padding: var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-bg-subtle);
    box-shadow: var(--shadow-md);
  }
  .demo-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1);
    border-radius: var(--radius-md);
    background: var(--color-accent-subtle);
    height: var(--control-md);
  }
  .demo-row.wrong {
    border-radius: var(--radius-lg);
  }
  figcaption {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    font: var(--type-ui);
  }
  .formula {
    font: var(--type-code);
    font-variant-numeric: tabular-nums;
    color: var(--color-fg-muted);
  }
  .formula b {
    color: var(--color-accent-text);
    font: var(--type-label);
  }

  .press-demo {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }
  .motion {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: 0;
  }
  .motion-row {
    display: grid;
    grid-template-columns: 9rem 12rem minmax(8rem, 20rem) 1fr;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
  }
  .motion-row:hover {
    background: var(--color-surface-hover);
  }
  .track {
    position: relative;
    height: var(--space-3);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-full);
    box-shadow: inset 0 1px 0 var(--color-edge);
  }
  .dot {
    position: absolute;
    inset-block: 1px;
    inset-inline-start: 1px;
    aspect-ratio: 1;
    background: var(--color-accent);
    border-radius: var(--radius-full);
    transition-property: inset-inline-start;
    transition-timing-function: var(--ease-standard);
  }
  .motion-row:hover .dot {
    inset-inline-start: calc(100% - var(--space-3) + 1px);
  }
  .two {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(var(--width-form), 1fr));
    gap: var(--space-6);
  }
</style>
