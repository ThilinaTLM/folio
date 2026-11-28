<script lang="ts">
  import { onMount } from 'svelte';
  import { Table } from '#lib/components/index.ts';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Section from '#lib/design/Section.svelte';
  import { readValues, semanticTokens, withPrefix } from '#lib/tokens.ts';

  const families = withPrefix(semanticTokens, '--font-');
  const styles = withPrefix(semanticTokens, '--type-');
  const familyNote: Record<string, string> = {
    '--font-display': 'Titles and the wordmark only. Bricolage Grotesque.',
    '--font-sans': 'Everything else. Geist.',
    '--font-mono': 'Paths, IDs, sizes and code. Geist Mono.',
  };
  /** Split "14/20: default UI text" into spec and usage. */
  function parts(description: string): { spec: string; usage: string } {
    const [spec, ...rest] = description.split(': ');
    return { spec, usage: rest.join(': ') };
  }
  const withTracking = ['--type-title', '--type-display'];
  const sample: Record<string, string> = {
    '--type-caption': 'Edited 3 minutes ago by Ada',
    '--type-ui': 'Quarterly plan.md in Roadmap',
    '--type-label': 'Quarterly plan.md',
    '--type-body': 'Folios keep the things agents make: diagrams, documents, sheets and forms.',
    '--type-heading': 'Share this folder',
    '--type-title': 'Quarterly plan',
    '--type-display': 'Share anything',
    '--type-code': 'docs/roadmap/2026-q1.md',
  };

  let values = $state<Record<string, string>>({});
  onMount(() => (values = readValues(families)));
</script>

<PageHeader
  title="Typography"
  lead="Eight styles and three families. A style is one token: set it with the font shorthand and size, weight and line height come with it."
/>

<Section
  title="Type styles"
  description="Apply with font: var(--type-*). Add letter-spacing: var(--tracking-display) with title and display. There are no separate size or line-height tokens, and one weight modifier (below)."
>
  <Table aria-label="Type styles">
    <thead>
      <tr><th scope="col">Style</th><th>Size / line</th><th>Use it for</th><th>Sample</th></tr>
    </thead>
    <tbody>
      {#each styles as token (token.name)}
        {@const info = parts(token.description)}
        <tr>
          <td>
            <div class="name">{token.name.replace('--type-', '')}</div>
            <code>{token.name}</code>
          </td>
          <td class="size">{info.spec}</td>
          <td class="usage">{info.usage}</td>
          <td>
            <span
              class="sample"
              style:font="var({token.name})"
              style:letter-spacing={withTracking.includes(token.name)
                ? 'var(--tracking-display)'
                : undefined}>{sample[token.name]}</span
            >
          </td>
        </tr>
      {/each}
    </tbody>
  </Table>
</Section>

<Section
  title="Weight"
  description="One modifier, --weight-strong (600), placed after a font shorthand. It marks section labels, table headers, question labels and strong text; nothing else gets a custom weight."
>
  <div class="weights">
    <p class="w-sample" style:font="var(--type-ui)">
      Quarterly plan: regular (the style's own weight)
    </p>
    <p class="w-sample" style:font="var(--type-ui)" style:font-weight="var(--weight-strong)">
      Quarterly plan: <code>font: var(--type-ui); font-weight: var(--weight-strong);</code>
    </p>
    <p class="w-sample" style:font="var(--type-caption)" style:font-weight="var(--weight-strong)">
      Section label: caption + strong
    </p>
    <p class="w-sample" style:font="var(--type-body)" style:font-weight="var(--weight-strong)">
      Question label: body + strong
    </p>
  </div>
</Section>

<Section title="Families">
  <div class="families">
    {#each families as token (token.name)}
      <div class="family">
        <div class="family-head"><code>{token.name}</code><span>{token.description}</span></div>
        <p class="family-sample" style:font-family="var({token.name})">Aa Bb Cc 0123456789</p>
        <p class="family-text" style:font-family="var({token.name})">
          Sphinx of black quartz, judge my vow. Agents publish, people review.
        </p>
        <p class="family-note">{familyNote[token.name]}</p>
        <p class="family-value">{values[token.name] ?? ''}</p>
      </div>
    {/each}
  </div>
</Section>

<style>
  code {
    font: var(--type-code);
    white-space: nowrap;
  }
  .families {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(var(--width-panel), 1fr));
    gap: var(--space-4);
  }
  .family {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    box-shadow: var(--shadow-md);
  }
  .family-head {
    display: flex;
    flex-direction: column;
  }
  .family-head span,
  .family-note,
  .family-value {
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .family-value {
    font-family: var(--font-mono);
  }
  .family-sample {
    font: var(--type-heading);
  }
  .weights {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .w-sample {
    margin: 0;
  }
  .name {
    font: var(--type-label);
  }
  .size {
    font: var(--type-code);
    white-space: nowrap;
  }
  .usage {
    font: var(--type-ui);
    color: var(--color-fg-muted);
    max-width: var(--width-panel);
  }
</style>
