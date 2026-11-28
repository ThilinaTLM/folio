<script lang="ts">
  import { LogoMark, Wordmark } from '#lib/components/index.ts';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Section from '#lib/design/Section.svelte';
</script>

<PageHeader
  title="Brand"
  lead="A desk of paper sheets: playful, but made by hand. Signature details: the folded-corner sheet, paper edges under raised things, pressable controls, and Bricolage Grotesque for display."
/>

<Section
  title="Wordmark"
  description="Lowercase 'folio' in the display face, weight 800, tracking -0.03em."
>
  <div class="stage">
    <div class="tile"><Wordmark size="display" /></div>
    <div class="tile tile-inverse"><Wordmark size="display" /></div>
  </div>
</Section>

<Section
  title="Logo mark"
  description="A fan of three sheets. The front one is the folded-corner sheet from the file icons, in --color-accent; the two behind use the markdown and sheet kind colors. Also the favicon (static/favicon.svg)."
>
  <div class="stage">
    <div class="tile"><LogoMark size={128} title="folio logo mark" /></div>
    <div class="tile tile-accent"><LogoMark size={128} inverse /></div>
    <div class="tile lockup"><LogoMark size={48} /><Wordmark size="title" /></div>
    <div class="sizes">
      <LogoMark size={16} /><LogoMark size={24} /><LogoMark size={32} /><LogoMark size={48} />
    </div>
  </div>
</Section>

<Section title="Status">
  <div class="status" role="status">
    <strong>Brand direction chosen: Playful.</strong>
    Brand values live only in the <code>BRAND</code> blocks of <code>tokens.css</code> and
    <code>fonts.css</code>.
  </div>
</Section>

<style>
  .stage {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4);
  }
  .tile {
    display: grid;
    place-items: center;
    flex: 1 1 var(--width-form);
    min-height: 10rem;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .tile-inverse {
    background: var(--color-fg);
  }
  .tile-inverse :global(.wordmark) {
    color: var(--color-bg);
  }
  .tile-accent {
    background: var(--color-accent);
  }
  .lockup {
    display: flex;
    gap: var(--space-3);
  }
  .sizes {
    display: flex;
    align-items: flex-end;
    gap: var(--space-4);
  }
  .status {
    padding: var(--space-4);
    background: var(--color-accent-subtle);
    border: 1px solid var(--color-accent);
    border-radius: var(--radius-lg);
  }
  code {
    padding-inline: var(--space-1);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-sm);
  }
</style>
