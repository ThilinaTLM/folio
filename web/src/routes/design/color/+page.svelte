<script lang="ts">
  import ColorPanel from '#lib/design/ColorPanel.svelte';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import PrimitiveScales from '#lib/design/PrimitiveScales.svelte';
  import Section from '#lib/design/Section.svelte';
  import { semanticTokens, type Token } from '#lib/tokens.ts';

  const colorTokens = semanticTokens.filter((t) => t.group.startsWith('Color'));
  const showContrast = (t: Token) =>
    /^--color-(fg|accent-text|accent|focus|danger|success|warning|info|kind-)/.test(t.name) &&
    !/-subtle$/.test(t.name.replace('--color-fg-subtle', '')) &&
    t.name !== '--color-accent-fg' &&
    t.name !== '--color-accent-hover';
  const pairs: [string, string][] = [
    ['--color-accent-fg', '--color-accent'],
    ['--color-accent-fg', '--color-accent-hover'],
    ['--color-accent-text', '--color-accent-subtle'],
    ['--color-fg', '--color-surface'],
    ['--color-fg-muted', '--color-surface'],
    ['--color-fg-muted', '--color-bg-subtle'],
  ];
</script>

<PageHeader
  title="Color"
  lead="Components use only semantic tokens. They resolve per color scheme with light-dark(). Names and descriptions are parsed from tokens.css; values are read live with getComputedStyle."
/>

<Section
  title="Semantic tokens"
  description="Light and dark side by side. Ratios are WCAG contrast against --color-bg in that scheme: text needs 4.5:1; icons, focus rings and large text need 3:1."
>
  <div class="pair">
    <ColorPanel scheme="light" tokens={colorTokens} contrastFor={showContrast} {pairs} />
    <ColorPanel scheme="dark" tokens={colorTokens} contrastFor={showContrast} {pairs} />
  </div>
</Section>

<Section
  title="Primitive palette"
  description="Raw values. Scheme-independent, so shown once. Components must not use these directly."
>
  <PrimitiveScales />
</Section>

<style>
  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
    align-items: start;
  }
  @media (max-width: 1100px) {
    .pair {
      grid-template-columns: 1fr;
    }
  }
</style>
