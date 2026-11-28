<script lang="ts">
  import Bell from '@lucide/svelte/icons/bell';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Copy from '@lucide/svelte/icons/copy';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import FileText from '@lucide/svelte/icons/file-text';
  import FolderPlus from '@lucide/svelte/icons/folder-plus';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';
  import Minus from '@lucide/svelte/icons/minus';
  import Square from '@lucide/svelte/icons/square';
  import Pin from '@lucide/svelte/icons/pin';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Upload from '@lucide/svelte/icons/upload';
  import X from '@lucide/svelte/icons/x';
  import '#lib/styles/canvas.css';
  import { Panel, Places, Pod, Tool, Trail } from '#lib/canvas/index.ts';
  import { FolderIcon, Icon, type MenuEntry } from '#lib/components/index.ts';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Section from '#lib/design/Section.svelte';
  import { store } from '#lib/mock/index.ts';

  const slotNames = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'] as const;
  const menu: MenuEntry[] = [
    { value: 'pin', label: 'Pin', icon: Pin },
    { value: 'copy', label: 'Copy path', icon: Copy },
    { type: 'separator' },
    { value: 'trash', label: 'Move to trash', icon: Trash2, danger: true },
  ];
  let lastAction = $state('none yet');

  /** Deepest mock file, so the trail shows several ancestors. */
  const deep = $derived(
    store.files.reduce((a, f) => (store.ancestors(f).length > store.ancestors(a).length ? f : a), store.files[0]),
  );
</script>

{#snippet code(src: string)}
  <pre class="code"><code>{src}</code></pre>
{/snippet}

<PageHeader
  title="Canvas"
  lead="The folder graph fills the window. There is no sidebar or top bar: controls float in islands, and everything that is not the graph pops up as a sheet. Import from #lib/canvas/index.ts."
/>

<Section
  id="placement"
  title="Placement"
  description="An Island puts its content in one of six stage slots, and exists only while its screen needs it."
>
  <div class="split">
    <div class="slots" aria-label="The six stage slots">
      {#each slotNames as s (s)}
        <span class="slot" data-at={s}>{s}</span>
      {/each}
      <span class="graph-hint">graph</span>
    </div>
    <div class="prose">
      <p>
        <code>tl</code> places and trail, <code>tc</code> the prompt, <code>tr</code> account and
        notifications, <code>bl</code> notes, <code>bc</code> the dock, <code>br</code> status. Several
        islands in one slot stack by <code>order</code>, nearest the edge first.
      </p>
      <ul>
        <li><strong>Only when needed.</strong> Wrap the island in <code>{'{#if}'}</code>: it animates in from its edge and leaves when the condition ends (selection bar, unsaved changes).</li>
        <li><strong>steady.</strong> Stays visible while the stage is hushed. For the prompt and unsaved changes.</li>
        <li><strong>Hush on scroll.</strong> <code>stage.hush()</code> fades islands while the user reads; any pointer movement brings them back.</li>
        <li>An open sheet makes the folder’s own islands step aside; a full-viewport sheet also hides <code>tl</code> and <code>tr</code>.</li>
      </ul>
    </div>
  </div>
  {@render code(`<!-- any screen: islands exist while their block is rendered -->
<Island at="bc" id="dock">
  <Pod><Tool icon={Upload} label="Upload" shortcut="u" /></Pod>
</Island>
{#if selected.length}
  <Island at="bc" id="selection" order={1}>…</Island>
{/if}

<!-- once, in routes/(app)/+layout.svelte: renders every slot -->
<Stage />`)}
  <p class="note">
    Stage and Island use fixed positioning and register global state, so they are not mounted on this page.
  </p>
</Section>

<Section
  id="surfaces"
  title="Surfaces"
  description="Pod is the surface every island is drawn on: rounded, slightly translucent, blurred over the graph."
>
  <div class="grid">
    <div class="cell">
      <h3>Pod · bar</h3>
      <div class="stage">
        <Pod label="Example">
          <Tool icon={Upload} label="Upload" hint="Add files to this folder" shortcut="u" />
          <Tool icon={FolderPlus} label="New folder" shortcut="shift+n" />
          <Tool icon={Share2} label="Share" />
        </Pod>
      </div>
      {@render code(`<Pod label="Dock">…Tools…</Pod>`)}
    </div>
    <div class="cell">
      <h3>Pod · accent</h3>
      <div class="stage">
        <Pod tone="accent" label="Selection">
          <Tool icon={X} label="Clear selection" />
          <Tool icon={Trash2} label="Move to trash" tone="danger" />
        </Pod>
      </div>
      {@render code(`<Pod tone="accent">…</Pod>   <!-- selection mode -->`)}
    </div>
    <div class="cell">
      <h3>Pod · separators and count</h3>
      <div class="stage">
        <Pod tone="accent" label="Selection">
          <span class="count">3 selected</span>
          <span class="sep"></span>
          <Tool icon={Share2} label="Share" />
          <Tool icon={Copy} label="Copy" />
          <span class="sep"></span>
          <Tool icon={Trash2} label="Move to trash" tone="danger" />
        </Pod>
      </div>
      {@render code(`<Pod tone="accent">
  <span class="count">3 selected</span>
  <span class="sep"></span>
  <Tool … />
</Pod>`)}
    </div>
    <div class="cell">
      <h3>Panel</h3>
      <div class="stage">
        <Panel title="README" onclose={() => {}}>
          {#snippet glyph()}<Icon icon={FileText} size="sm" />{/snippet}
          <p class="panel-text">A titled floating card for a note, a peek or a small form. Taller content scrolls inside.</p>
        </Panel>
      </div>
      {@render code(`<Panel title="README" onclose={…}>…</Panel>
<Panel title="Details" width="panel">…</Panel>`)}
    </div>
  </div>
</Section>

<Section
  id="controls"
  title="Controls"
  description="Tool is an icon-only control. The text lives in a rich tooltip: name, shortcut, one line of help. Hover or focus any tool below."
>
  <div class="tools">
    <div class="tool-cell">
      <Pod><Tool icon={Upload} label="Upload" hint="Add files to this folder" shortcut="u" /></Pod>
      <span>plain</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Maximize2} label="Full viewport" hint="Use the whole window" shortcut="f" pressed /></Pod>
      <span>pressed</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Upload} label="Upload" tone="accent" hint="The one primary action" /></Pod>
      <span>accent</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Trash2} label="Delete forever" tone="danger" hint="Cannot be undone" /></Pod>
      <span>danger</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Trash2} label="Trash" badge={4} /></Pod>
      <span>badge count</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Bell} label="Notifications" badge={true} /></Pod>
      <span>badge dot</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Ellipsis} label="More" {menu} onAction={(v) => (lastAction = v)} /></Pod>
      <span>menu · last: {lastAction}</span>
    </div>
    <div class="tool-cell">
      <Pod>
        <Tool label="acme" hint="/projects/acme">
          {#snippet glyph()}<FolderIcon size={20} color="pink" />{/snippet}
        </Tool>
      </Pod>
      <span>glyph snippet</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Upload} label="Upload" disabled /></Pod>
      <span>disabled</span>
    </div>
  </div>
  {@render code(`<Tool icon={Upload} label="Upload" hint="Add files to this folder" shortcut="u" onclick={…} />
<Tool icon={Maximize2} label="Full viewport" pressed={full} />
<Tool icon={Upload} label="Upload" tone="accent" />            <!-- the one primary action -->
<Tool icon={Trash2} label="Delete forever" tone="danger" />
<Tool icon={Trash2} label="Trash" badge={count} />               <!-- number, or true for a dot -->
<Tool icon={Ellipsis} label="More" menu={entries} onAction={run} />
<Tool label="acme" href="/files/acme">{#snippet glyph()}<FolderIcon … />{/snippet}</Tool>
<Tool … side="bottom" />                                          <!-- tooltip side: top (default), bottom, left, right -->`)}
  <ul class="rules">
    <li>Always give a <code>label</code>: it is the accessible name and the tooltip title. <code>hint</code> is one short line; <code>shortcut</code> renders as keys.</li>
    <li>Set <code>side</code> away from the screen edge: <code>bottom</code> for top islands, <code>top</code> for bottom ones.</li>
    <li>One accent tool per screen.</li>
  </ul>
</Section>

<Section
  id="trail-places"
  title="Trail and Places"
  description="Where you are and where you can go, as icons. Both are live here and link into the app."
>
  <div class="grid">
    <div class="cell">
      <h3>Trail</h3>
      <div class="stage">
        <Pod label="Trail">{#if deep}<Trail item={deep} side="bottom" />{/if}</Pod>
      </div>
      <p class="note">Each ancestor folder is a Tool; its name and path are in the tooltip.</p>
      {@render code(`<Trail item={file} />`)}
    </div>
    <div class="cell">
      <h3>Places</h3>
      <div class="stage"><Places /></div>
      <p class="note">Home, Recent, Shared links and Trash (with its count). The current place is pressed.</p>
      {@render code(`<Island at="tl" id="places"><Places /></Island>`)}
    </div>
  </div>
</Section>

<Section
  id="graph"
  title="Graph"
  description="The folder graph is the canvas itself: the current folder in the middle, its children as nodes joined by edges. Click a node to open it."
>
  <div class="graph" role="img" aria-label="Illustration of the folder graph">
    <svg viewBox="0 0 400 160" preserveAspectRatio="xMidYMid meet">
      <g class="edges">
        <line x1="200" y1="80" x2="80" y2="40" />
        <line x1="200" y1="80" x2="90" y2="125" />
        <line x1="200" y1="80" x2="320" y2="35" />
        <line x1="200" y1="80" x2="325" y2="120" />
      </g>
      <circle class="node core" cx="200" cy="80" r="20" />
      <circle class="node" cx="80" cy="40" r="13" />
      <circle class="node" cx="90" cy="125" r="11" />
      <circle class="node" cx="320" cy="35" r="12" />
      <circle class="node" cx="325" cy="120" r="14" />
    </svg>
  </div>
  {@render code(`<FolderCanvas />   <!-- Graph + the folder's islands -->`)}
</Section>

<Section
  id="sheet"
  title="Sheet"
  description="A pop-up window over the dimmed graph for anything that is not the graph: a file, settings, trash, a form builder."
>
  <p class="note">
    Static mock of the header row, built from the same Tools. A real Sheet is fixed to the viewport and
    registers Esc, f, j and k, so it is not mounted here.
  </p>
  <div class="mock-sheet">
    <header class="mock-head">
      <span class="mock-lead"><Trail item={deep} side="bottom" /></span>
      <span class="mock-glyph"><Icon icon={FileText} size="md" /></span>
      <h4>q3-review.md</h4>
      <span class="mock-tools">
        <Tool icon={Share2} label="Share" side="bottom" />
        <Tool icon={Trash2} label="Move to trash" side="bottom" />
        <span class="sep"></span>
        <Tool icon={ChevronLeft} label="Previous file" hint="Previous" shortcut="k" side="bottom" />
        <Tool icon={ChevronRight} label="Next file" hint="Next" shortcut="j" side="bottom" />
        <span class="sep"></span>
        <Tool icon={Minus} label="Minimise" hint="Keep it in the dock" shortcut="m" side="bottom" />
        <Tool icon={Square} label="Maximise" hint="Or drag to an edge to snap" shortcut="f" side="bottom" />
        <Tool icon={X} label="Close" hint="Back to the folder" shortcut="escape" side="bottom" />
      </span>
    </header>
    <div class="mock-body">content</div>
  </div>
  {@render code(`<Sheet title="Trash" onclose={close} prev={…} next={…}>
  {#snippet lead()}<Trail item={file} />{/snippet}
  {#snippet glyph()}<Icon icon={Trash2} size="md" />{/snippet}
  {#snippet actions()}<Tool icon={…} label="Empty trash" side="bottom" />{/snippet}
  {#snippet aside()}…comments…{/snippet}
  …content…
</Sheet>`)}
  <ul class="rules">
    <li>Header: lead · glyph · title · actions · previous/next (j / k) · minimise (m) · maximise (f) · close (Esc).</li>
    <li>A Sheet is a window's chrome: drag the header to move, edges to resize, to a screen edge to snap; minimise sends it to the dock. <code>size</code> (<code>reading</code> or <code>wide</code>) sets the body padding; <code>aside</code> adds a side column; <code>useWindow()</code> tells content whether its window is focused.</li>
    <li>Full-viewport state is remembered; the sheet header then takes the top row.</li>
  </ul>
</Section>

<style>
  code {
    padding-inline: var(--space-1);
    background: var(--color-bg-subtle);
    border-radius: var(--radius-sm);
  }
  .code {
    padding: var(--space-3) var(--space-4);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    overflow-x: auto;
    font: var(--type-code);
  }
  .code code {
    padding: 0;
    background: none;
  }
  .note,
  .prose p,
  .rules {
    color: var(--color-fg-muted);
    font: var(--type-ui);
    max-width: var(--width-reading);
  }
  .rules {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding-inline-start: var(--space-5);
    list-style: disc;
  }
  .prose {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .prose ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-inline-start: var(--space-5);
    list-style: disc;
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .split {
    display: grid;
    grid-template-columns: minmax(0, var(--width-panel)) minmax(0, 1fr);
    gap: var(--space-6);
    align-items: start;
  }
  .slots {
    position: relative;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: 5rem 5rem;
    gap: var(--space-2);
    padding: var(--space-2);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .slot {
    z-index: 1;
    display: grid;
    place-items: center;
    font: var(--type-label);
    color: var(--color-accent-text);
    border: 1px dashed var(--color-accent);
    border-radius: var(--radius-full);
    align-self: start;
    height: var(--control-md);
    background: var(--color-surface);
  }
  .slot[data-at^='b'] {
    align-self: end;
    grid-row: 2;
  }
  .slot[data-at='tl'], .slot[data-at='bl'] { grid-column: 1; }
  .slot[data-at='tc'], .slot[data-at='bc'] { grid-column: 2; }
  .slot[data-at='tr'], .slot[data-at='br'] { grid-column: 3; }
  .slot[data-at^='t'] { grid-row: 1; }
  .graph-hint {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font: var(--type-caption);
    color: var(--color-fg-subtle);
    pointer-events: none;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-panel), 1fr));
    gap: var(--space-6);
  }
  .cell {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
  }
  h3 {
    font: var(--type-label);
  }
  .stage {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 7rem;
    padding: var(--space-6) var(--space-4);
    background:
      radial-gradient(circle at 1px 1px, var(--color-border) 1px, transparent 0) 0 0 / var(--space-5) var(--space-5),
      var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .panel-text {
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-6);
    padding: var(--space-6);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .tool-cell {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  .graph {
    padding: var(--space-4);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .graph svg {
    display: block;
    width: 100%;
    max-height: 14rem;
  }
  .edges line {
    stroke: var(--color-border-strong);
    stroke-width: 1.5;
  }
  .node {
    fill: var(--color-surface);
    stroke: var(--color-border-strong);
    stroke-width: 1.5;
  }
  .node.core {
    fill: var(--color-accent);
    stroke: var(--color-accent);
  }
  .mock-sheet {
    max-width: calc(var(--width-reading) + var(--space-12));
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg);
  }
  .mock-head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--color-border);
  }
  .mock-lead,
  .mock-glyph,
  .mock-tools {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    flex: none;
  }
  .mock-head h4 {
    flex: 1;
    min-width: 0;
    font: var(--type-heading);
  }
  .mock-tools .sep {
    width: 1px;
    height: var(--icon-md);
    margin-inline: var(--space-1);
    background: var(--color-border);
  }
  .mock-body {
    padding: var(--space-8);
    color: var(--color-fg-subtle);
    font: var(--type-caption);
    text-align: center;
  }
  @media (max-width: 1100px) {
    .split {
      grid-template-columns: 1fr;
    }
  }
</style>
