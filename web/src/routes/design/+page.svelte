<script lang="ts">
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Section from '#lib/design/Section.svelte';
  import { designNav } from '#lib/design/nav.ts';
  import { screenGroups } from '#lib/design/screens.ts';
  import { primitiveTokens, semanticTokens } from '#lib/tokens.ts';

  const pages = designNav.filter((n) => n.href !== '/design');
  const blurbs: Record<string, string> = {
    '/design/brand': 'Wordmark, logo mark slot, and the status of the brand direction.',
    '/design/color':
      'Every primitive and semantic color token, in light and dark, with contrast ratios.',
    '/design/typography': 'Font families and the type scale.',
    '/design/spacing': 'Space scale, radius, elevation and motion.',
    '/design/components': 'Every primitive the app uses, with the variants in use and where.',
    '/design/screens':
      'Every screen and state of the app, live: the real app in frames, on fixture data.',
    '/design/canvas':
      'The canvas kit: islands, pods, tools with rich tooltips, flyouts, chips and window chrome.',
    '/design/kinds': 'The seven file kinds and nine folder colors: icons, colors and extensions.',
    '/design/patterns':
      'Screen mocks that compose components, from the empty folder to the canvas.',
  };

  /** Every UI pattern the app ships, and where its gallery entry lives. Keep in sync when adding or removing one. */
  const inventory = [
    {
      group: 'Screens and states',
      href: '/design/screens',
      items: screenGroups.flatMap((g) => g.scenes.map((sc) => `${g.title}: ${sc.title}`)),
    },
    {
      group: 'Tokens',
      href: '/design/color',
      items: [
        'Color (surfaces, text, borders, accent, status, file kinds, folders)',
        'Type styles',
        'Space',
        'Radius',
        'Elevation',
        'Motion',
        'Layering',
        'Sizing',
        'Layout widths',
      ],
    },
    {
      group: 'Primitives',
      href: '/design/components',
      items: [
        'Button',
        'IconButton',
        'TextField',
        'SearchInput',
        'SegmentedControl',
        'CodeEditor',
        'Menu',
        'Toast',
        'SectionNav',
        'Breadcrumbs',
        'Banner',
        'Spinner',
        'Progress',
        'Badge',
        'Table',
        'Avatar',
        'Kbd',
        'CopyField',
        'Card',
        'EmptyState',
      ],
    },
    {
      group: 'Canvas kit',
      href: '/design/canvas',
      items: [
        'Stage + Island',
        'Pod',
        'Tool',
        'ActionGrid',
        'Flyout',
        'Confirm',
        'InlineName',
        'Chips',
        'Tray',
        'Places',
        'Graph',
        'Sheet (window)',
        'Windows dock (app only)',
        'Prompt palette (app only)',
      ],
    },
    {
      group: 'Icons and brand',
      href: '/design/kinds',
      items: [
        'Icon (lib/icons)',
        'FileIcon',
        'FolderIcon',
        'LogoMark',
        'Wordmark',
        'ColorSchemeSwitch',
      ],
    },
    {
      group: 'Content',
      href: '/design/typography',
      items: ['Prose (rendered Markdown)'],
    },
  ];
</script>

<PageHeader
  title="Design system"
  lead="Folio is an agent-first file sharing app. The UI is for people: viewing, reviewing and small edits. It should feel quiet, fast and legible, and let the artifacts take center stage."
/>

<Section title="Principles">
  <ul class="principles" role="list">
    <li>
      <strong>Content first.</strong> Chrome stays neutral; color is reserved for meaning (actions, status,
      file kinds).
    </li>
    <li>
      <strong>Dense but calm.</strong> Compact 28–40px controls, a 4px space grid, hairline borders over
      heavy shadows.
    </li>
    <li>
      <strong>Accessible by default.</strong> Visible focus rings, 4.5:1 text contrast, keyboard-complete
      components (ui-sdk), reduced-motion respected.
    </li>
    <li>
      <strong>Themeable by tokens.</strong> Brand lives in a handful of values; components never hard-code
      a color, size or font.
    </li>
  </ul>
</Section>

<Section
  title="How tokens are layered"
  description="One file, two layers. Swap the brand in the primitives and everything follows."
>
  <ol class="layers" role="list">
    <li>
      <h3>1 · Primitive <small>{primitiveTokens.length} tokens</small></h3>
      <p>
        Raw palette: <code>--gray-*</code> and <code>--accent-*</code>. Only
        <code>tokens.css</code> may reference them.
      </p>
    </li>
    <li>
      <h3>2 · Semantic <small>{semanticTokens.length} tokens</small></h3>
      <p>
        Roles: <code>--color-bg</code>, <code>--color-accent</code>, <code>--space-4</code>,
        <code>--radius</code>… Colors use <code>light-dark()</code>, resolved from the
        <code>color-scheme</code>
        that ui-sdk's <code>createColorScheme</code> sets via <code>data-color-scheme</code> on
        <code>&lt;html&gt;</code>.
      </p>
    </li>
    <li>
      <h3>3 · Components</h3>
      <p>
        Plain CSS in <code>components.css</code>, keyed by <code>[data-slot]</code> and state
        attributes (<code>data-open</code>, <code>data-pressed</code>, <code>data-disabled</code>…).
        Semantic tokens only.
      </p>
    </li>
  </ol>
  <pre class="snippet"><code
      >:root &#123; --gray-900: #18181b; &#125;                                   /* primitive */
:root &#123; --color-fg: light-dark(var(--gray-900), var(--gray-50)); &#125; /* semantic */
[data-slot='button'] &#123; color: var(--color-fg); &#125;                  /* component */</code
    ></pre>
  <p class="note">
    The pages in this section parse <code>tokens.css</code> for names and read values with
    <code>getComputedStyle</code>, so they cannot drift from the real tokens.
  </p>
</Section>

<Section
  title="Inventory"
  description="Every UI pattern the app uses today. Nothing unused stays in the kit: if it is not here, it is not in src/lib."
>
  <dl class="inventory">
    {#each inventory as g (g.group)}
      <div>
        <dt><a href={g.href}>{g.group}</a> <small>{g.items.length}</small></dt>
        <dd>
          <ul role="list">
            {#each g.items as item (item)}<li>{item}</li>{/each}
          </ul>
        </dd>
      </div>
    {/each}
  </dl>
</Section>

<Section title="Pages">
  <ul class="cards" role="list">
    {#each pages as item (item.href)}
      <li>
        <a href={item.href}>
          <strong>{item.label}</strong>
          <span>{blurbs[item.href]}</span>
        </a>
      </li>
    {/each}
  </ul>
</Section>

<style>
  .principles,
  .layers {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: 0;
  }
  .principles li {
    padding: var(--space-3) var(--space-4);
    background: var(--color-bg-subtle);
    border-radius: var(--radius);
    border: 1px solid var(--color-border);
  }
  .layers li {
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  .layers h3 {
    font: var(--type-body);
    margin-bottom: var(--space-1);
  }
  .layers small {
    margin-inline-start: var(--space-2);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  code {
    padding-inline: var(--space-1);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-sm);
  }
  .snippet {
    padding: var(--space-4);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    overflow-x: auto;
    font: var(--type-ui);
  }
  .snippet code {
    padding: 0;
    background: none;
  }
  .note {
    color: var(--color-fg-muted);
  }
  .inventory {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-tile), 1fr));
    gap: var(--space-4);
    margin: 0;
  }
  .inventory > div {
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  .inventory dt {
    margin-bottom: var(--space-2);
    font: var(--type-label);
  }
  .inventory dt a {
    color: var(--color-fg);
  }
  .inventory small {
    margin-inline-start: var(--space-1);
    font: var(--type-caption);
    color: var(--color-fg-subtle);
  }
  .inventory dd {
    margin: 0;
  }
  .inventory ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    padding: 0;
  }
  .inventory li {
    padding: 0 var(--space-2);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-sm);
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-panel), 1fr));
    gap: var(--space-3);
    padding: 0;
  }
  .cards a {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    height: 100%;
    padding: var(--space-4);
    color: var(--color-fg);
    text-decoration: none;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    transition:
      border-color var(--duration-fast) var(--ease-standard),
      background-color var(--duration-fast) var(--ease-standard);
  }
  .cards a:hover {
    border-color: var(--color-border-strong);
    background: var(--color-surface-hover);
  }
  .cards span {
    color: var(--color-fg-muted);
    font: var(--type-ui);
  }
</style>
