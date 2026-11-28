<script lang="ts">
  import {
    Bell,
    Close,
    Code,
    Columns,
    Copy,
    Download,
    Duplicate,
    ExternalLink,
    Eye,
    FileText,
    FolderPlus,
    Maximize,
    Move,
    More,
    MoreVertical,
    Pencil,
    Pin,
    Share,
    Trash,
    Upload,
  } from '#lib/icons/index.ts';
  import '#lib/styles/canvas.css';
  import {
    Chips,
    Confirm,
    Flyout,
    InlineName,
    Panel,
    Places,
    Pod,
    Tool,
    WindowGlyph,
    type ConfirmRequest,
  } from '#lib/canvas/index.ts';
  import { newMenu } from '#lib/app/actions.ts';
  import Tray from '#lib/app/viewers/Tray.svelte';
  import { Button, FolderIcon, Icon, type MenuEntry } from '#lib/components/index.ts';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Section from '#lib/design/Section.svelte';

  const slotNames = ['tl', 'tc', 'tr', 'bl', 'br'] as const;
  const menu: MenuEntry[] = [
    { value: 'pin', label: 'Pin', icon: Pin },
    { value: 'copy', label: 'Copy path', icon: Copy },
    { type: 'separator' },
    { value: 'trash', label: 'Move to trash', icon: Trash, danger: true },
  ];
  const fileMenu: MenuEntry[] = [
    { type: 'label', label: 'q3-review.md' },
    { value: 'open', label: 'Open', icon: ExternalLink, group: 'tiles' },
    { value: 'share', label: 'Share', icon: Share, group: 'tiles' },
    { value: 'download', label: 'Download', icon: Download, group: 'tiles' },
    { value: 'rename', label: 'Rename', icon: Pencil, shortcut: 'f2', group: 'tiles' },
    { value: 'move', label: 'Move to', icon: Move, group: 'tiles' },
    { value: 'copy', label: 'Copy to', icon: Duplicate, group: 'tiles' },
    { value: 'trash', label: 'Move to trash', icon: Trash, danger: true, shortcut: 'delete' },
  ];
  const swatch = (name: string, current = false): MenuEntry => ({
    value: `color:${name}`,
    label: name[0].toUpperCase() + name.slice(1),
    group: 'swatches',
    color: `var(--color-folder-${name})`,
    current,
  });
  const folderMenu: MenuEntry[] = [
    { type: 'label', label: 'acme' },
    { value: 'open', label: 'Open', icon: ExternalLink, group: 'tiles' },
    { value: 'share', label: 'Share', icon: Share, group: 'tiles' },
    { value: 'rename', label: 'Rename', icon: Pencil, group: 'tiles' },
    { value: 'pin', label: 'Pin', icon: Pin, group: 'tiles' },
    { value: 'color:', label: 'Default', group: 'swatches' },
    swatch('pink', true),
    swatch('red'),
    swatch('green'),
    swatch('blue'),
    { value: 'trash', label: 'Move to trash', icon: Trash, danger: true },
  ];
  let lastAction = $state('none yet');
  let gridAction = $state('none yet');

  let flyoutOpen = $state(false);
  let flyoutAnchor = $state<HTMLElement>();
  let expiry = $state<string | null>('week');
  let ask = $state<ConfirmRequest | null>(null);
  let confirmed = $state('nothing yet');

  let renaming = $state(false);
  let renamed = $state('q3-review.md');
  function validate(name: string) {
    if (name.toLowerCase() === 'taken') return 'A file with that name already exists.';
    renamed = name;
    renaming = false;
  }

  let chip = $state<string | null>('week');
  const chipOptions = [
    { value: 'day', label: '1 day' },
    { value: 'week', label: '7 days' },
    { value: 'never', label: 'Never' },
    { value: 'custom', label: 'Custom' },
  ];
  let mode = $state('preview');
  const glyphs = ['prev', 'next', 'min', 'max', 'restore', 'close', 'search'] as const;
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
  description="An Island puts its content in one of five stage slots, and exists only while its screen needs it."
>
  <div class="split">
    <div class="slots" aria-label="The five stage slots">
      {#each slotNames as s (s)}
        <span class="slot" data-at={s}>{s}</span>
      {/each}
      <span class="graph-hint">graph</span>
    </div>
    <div class="prose">
      <p>
        <code>tl</code> places, <code>tc</code> the prompt, <code>tr</code> account and link status,
        <code>bl</code> notes, <code>br</code> the dock: a column of tools in the corner, with zoom
        and minimised windows beside it. Several islands in one slot stack by <code>order</code>,
        nearest the edge first (in <code>br</code> they stand in a row, bottom-aligned).
      </p>
      <ul>
        <li>
          <strong>Only when needed.</strong> Wrap the island in <code>{'{#if}'}</code>: it animates
          in from its edge and leaves when the condition ends (selection bar, unsaved changes).
        </li>
        <li>
          <strong>steady.</strong> Stays visible while the stage is hushed. For the prompt and unsaved
          changes.
        </li>
        <li>
          <strong>Hush on scroll.</strong> <code>stage.hush()</code> fades islands while the user reads;
          any pointer movement brings them back.
        </li>
        <li>
          An open sheet makes the folder’s own islands step aside; a full-viewport sheet also hides <code
            >tl</code
          >
          and <code>tr</code>.
        </li>
      </ul>
    </div>
  </div>
  {@render code(`<!-- any screen: islands exist while their block is rendered -->
<Island at="br" id="dock">
  <Pod orientation="vertical"><Tool icon={Upload} label="Upload" shortcut="u" side="left" /></Pod>
</Island>
{#if moved}
  <Island at="br" id="zoom" order={1}>…</Island>   <!-- beside the dock -->
{/if}

<!-- once, in routes/(app)/+layout.svelte: renders every slot -->
<Stage />`)}
  <p class="note">
    Stage and Island use fixed positioning and register global state, so they are not mounted on
    this page.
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
          <Tool icon={Share} label="Share" />
        </Pod>
      </div>
      {@render code(`<Pod label="Zoom">…Tools…</Pod>`)}
    </div>
    <div class="cell">
      <h3>Pod · vertical (the dock)</h3>
      <div class="stage">
        <Pod orientation="vertical" label="Dock">
          <Tool icon={FolderPlus} label="New folder" shortcut="n" side="left" />
          <Tool icon={Upload} label="Upload" shortcut="u" side="left" />
          <span class="sep"></span>
          <Tool icon={Share} label="Share" tone="accent" side="left" />
          <Tool
            icon={MoreVertical}
            label="More"
            {menu}
            onAction={(v) => (lastAction = v)}
            side="left"
            menuAlign="end"
          />
        </Pod>
      </div>
      {@render code(`<Pod orientation="vertical" label="Dock">
  <Tool … side="left" />      <!-- tooltips and menus open away from the edge -->
</Pod>                        <!-- a row again on phones -->`)}
    </div>
    <div class="cell">
      <h3>Pod · accent</h3>
      <div class="stage">
        <Pod tone="accent" label="Selection">
          <Tool icon={Close} label="Clear selection" />
          <Tool icon={Trash} label="Move to trash" tone="danger" />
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
          <Tool icon={Share} label="Share" />
          <Tool icon={Copy} label="Copy" />
          <span class="sep"></span>
          <Tool icon={Trash} label="Move to trash" tone="danger" />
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
          <p class="panel-text">
            A titled floating card for a note, a peek or a small form. Taller content scrolls
            inside.
          </p>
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
      <Pod
        ><Tool
          icon={Maximize}
          label="Full viewport"
          hint="Use the whole window"
          shortcut="f"
          pressed
        /></Pod
      >
      <span>pressed</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Upload} label="Upload" tone="accent" hint="The one primary action" /></Pod>
      <span>accent</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Trash} label="Delete forever" tone="danger" hint="Cannot be undone" /></Pod>
      <span>danger</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Trash} label="Trash" badge={4} /></Pod>
      <span>badge count</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={Bell} label="Notifications" badge={true} /></Pod>
      <span>badge dot</span>
    </div>
    <div class="tool-cell">
      <Pod><Tool icon={More} label="More" {menu} onAction={(v) => (lastAction = v)} /></Pod>
      <span>plain list · last: {lastAction}</span>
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
  <p class="note">
    The menu above is a plain list, for menus that are not about items (Account). Menus about files
    and folders are an action grid, below.
  </p>
  {@render code(`<Tool icon={Upload} label="Upload" hint="Add files to this folder" shortcut="u" onclick={…} />
<Tool icon={Maximize} label="Full viewport" pressed={full} />
<Tool icon={Upload} label="Upload" tone="accent" />            <!-- the one primary action -->
<Tool icon={Trash} label="Delete forever" tone="danger" />
<Tool icon={Trash} label="Trash" badge={count} />               <!-- number, or true for a dot -->
<Tool icon={More} label="More" menu={entries} onAction={run} />
<Tool label="acme" href="/files/acme">{#snippet glyph()}<FolderIcon … />{/snippet}</Tool>
<Tool … side="bottom" />                                          <!-- tooltip side: top (default), bottom, left, right -->`)}
  <ul class="rules">
    <li>
      Always give a <code>label</code>: it is the accessible name and the tooltip title.
      <code>hint</code>
      is one short line; <code>shortcut</code> renders as keys.
    </li>
    <li>
      Set <code>side</code> away from the screen edge: <code>bottom</code> for top islands,
      <code>top</code>
      for the bottom-left ones, <code>left</code> in the dock.
    </li>
    <li>One accent tool per screen.</li>
  </ul>
</Section>

<Section
  id="action-grid"
  title="Action grid"
  description="Entries with a group make a menu an action grid: tiles for safe actions, swatches for colours, rows (danger last). Tool menus and the context menu render it themselves."
>
  <div class="tools">
    <div class="tool-cell">
      <Pod
        ><Tool
          icon={More}
          label="File actions"
          menu={fileMenu}
          onAction={(v) => (gridAction = `file ${v}`)}
        /></Pod
      >
      <span>file: tiles + danger row</span>
    </div>
    <div class="tool-cell">
      <Pod
        ><Tool
          icon={More}
          label="Folder actions"
          menu={folderMenu}
          onAction={(v) => (gridAction = `folder ${v}`)}
        /></Pod
      >
      <span>folder: tiles + swatches + row</span>
    </div>
    <div class="tool-cell">
      <Pod
        ><Tool
          icon={FolderPlus}
          label="New"
          menu={newMenu}
          onAction={(v) => (gridAction = `new ${v}`)}
        /></Pod
      >
      <span>+ menu (newMenu)</span>
    </div>
  </div>
  <p class="note">lastAction: {gridAction}</p>
  {@render code(`const menu: MenuEntry[] = [
  { type: 'label', label: 'acme' },
  { value: 'share', label: 'Share', icon: Share, group: 'tiles' },
  { value: 'color:pink', label: 'Pink', group: 'swatches', color: 'var(--color-folder-pink)', current: true },
  { value: 'trash', label: 'Move to trash', icon: Trash, danger: true },   // ungrouped = a row
];
<Tool icon={More} label="More" {menu} onAction={run} />   // in the app: itemMenu(items) + runItemAction`)}
</Section>

<Section
  id="flyout"
  title="Flyout"
  description="An anchored card instead of a centred dialog: it grows from the control, Esc or a click outside closes it. Under 760px it becomes a bottom sheet."
>
  <div class="tools">
    <div class="tool-cell">
      <Pod
        ><Tool
          icon={Share}
          label="Share"
          pressed={flyoutOpen}
          onclick={(e) => {
            flyoutAnchor = e.currentTarget as HTMLElement;
            flyoutOpen = true;
          }}
        /></Pod
      >
      <span>opens a flyout</span>
    </div>
  </div>
  <Flyout bind:open={flyoutOpen} anchor={flyoutAnchor} title="Share link">
    <Chips label="Expires" options={chipOptions.slice(0, 3)} bind:value={expiry} />
    {#snippet footer()}
      <Button variant="ghost" onclick={() => (flyoutOpen = false)}>Done</Button>
    {/snippet}
  </Flyout>
  {@render code(`<Tool icon={Share} label="Share" onclick={(e) => { anchor = e.currentTarget; open = true; }} />
<Flyout bind:open {anchor} title="Share link" side="bottom" align="start">
  <Chips label="Expires" options={…} bind:value />
  {#snippet footer()}<Button variant="ghost">Done</Button>{/snippet}
</Flyout>`)}
</Section>

<Section
  id="confirm"
  title="Confirm in place"
  description="A tiny flyout at the pressed control, only for what cannot be undone. Focus starts on Cancel."
>
  <div class="tools">
    <div class="tool-cell">
      <Pod
        ><Tool
          icon={Trash}
          label="Delete forever"
          tone="danger"
          onclick={(e) =>
            (ask = {
              anchor: e.currentTarget as HTMLElement,
              message: 'Delete q3-review.md forever?',
              confirmLabel: 'Delete',
              run: () => {
                confirmed = 'deleted';
              },
            })}
        /></Pod
      >
      <span>result: {confirmed}</span>
    </div>
  </div>
  <Confirm bind:request={ask} />
  {@render code(`let ask = $state<ConfirmRequest | null>(null);
<Tool … onclick={(e) => (ask = { anchor: e.currentTarget as HTMLElement, message: 'Delete forever?', confirmLabel: 'Delete', run: del })} />
<Confirm bind:request={ask} />`)}
</Section>

<Section
  id="inline-name"
  title="Inline name"
  description="Rename where the name is drawn. Enter commits, Esc cancels, leaving commits. A returned message keeps the field open. Try an empty name or “taken”."
>
  <div class="stage">
    {#if renaming}
      <InlineName
        value={renamed}
        select="stem"
        label="New name"
        onsubmit={validate}
        oncancel={() => (renaming = false)}
      />
    {:else}
      <Button variant="ghost" onclick={() => (renaming = true)}>{renamed}</Button>
    {/if}
  </div>
  {@render code(`<InlineName value={item.name} select="stem" label="New name"
  onsubmit={(n) => (n === 'taken' ? 'Already exists.' : save(n))} oncancel={…} />`)}
</Section>

<Section
  id="chips"
  title="Chips"
  description="A compact single choice for a few short options. Arrow keys move the choice; the group is one tab stop."
>
  <div class="stage"><Chips label="Expires" options={chipOptions} bind:value={chip} /></div>
  <p class="note">chosen: {chip}</p>
  {@render code(
    `<Chips label="Expires" options={[{ value: 'week', label: '7 days' }, { value: 'custom', label: 'Custom' }]} bind:value />`,
  )}
</Section>

<Section
  id="tray"
  title="Tray"
  description="A soft tray of small icon Tools, like a file window's mode switch. The current one is a paper button (pressed), never an accent fill."
>
  <div class="stage">
    <Tray label="View mode">
      <Tool
        icon={Eye}
        label="Preview"
        size="sm"
        side="bottom"
        pressed={mode === 'preview'}
        onclick={() => (mode = 'preview')}
      />
      <Tool
        icon={Columns}
        label="Split"
        size="sm"
        side="bottom"
        pressed={mode === 'split'}
        onclick={() => (mode = 'split')}
      />
      <Tool
        icon={Code}
        label="Source"
        size="sm"
        side="bottom"
        pressed={mode === 'source'}
        onclick={() => (mode = 'source')}
      />
    </Tray>
  </div>
  {@render code(`<Tray label="View mode">
  <Tool icon={Eye} label="Preview" size="sm" pressed={mode === 'preview'} onclick={…} />
  <Tool icon={Code} label="Source" size="sm" pressed={mode === 'source'} onclick={…} />
</Tray>`)}
</Section>

<Section
  id="places"
  title="Places"
  description="Where you can go, as icons. Live here and linked into the app. Windows have no breadcrumb: the prompt names where you are."
>
  <div class="grid">
    <div class="cell">
      <div class="stage"><Places /></div>
      <p class="note">
        Home, Recent, Shared links and Trash (with its count). The current place is pressed.
      </p>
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
    Static mock of the header row, built from the same Tools. A real Sheet is fixed to the viewport
    and registers Esc, f, j and k, so it is not mounted here.
  </p>
  <div class="mock-sheet">
    <header class="mock-head">
      <span class="mock-glyph"><Icon icon={FileText} size="sm" /></span>
      <span class="mock-name"
        ><h4>q3-review.md</h4>
        <span class="mock-meta">Saved</span></span
      >
      <span class="mock-tools">
        <span class="wnav">
          <Tool label="Previous file" hint="Previous" shortcut="k" side="bottom" size="sm"
            >{#snippet glyph()}<WindowGlyph name="prev" />{/snippet}</Tool
          >
          <Tool label="Next file" hint="Next" shortcut="j" side="bottom" size="sm"
            >{#snippet glyph()}<WindowGlyph name="next" />{/snippet}</Tool
          >
        </span>
        <span class="wctl">
          <Tool label="Minimise" hint="Tuck it into the corner" shortcut="m" side="bottom" size="sm"
            >{#snippet glyph()}<WindowGlyph name="min" />{/snippet}</Tool
          >
          <Tool
            label="Maximise"
            hint="Or drag to an edge to snap"
            shortcut="f"
            side="bottom"
            size="sm">{#snippet glyph()}<WindowGlyph name="max" />{/snippet}</Tool
          >
          <Tool
            label="Close"
            hint="Back to the folder"
            shortcut="escape"
            side="bottom"
            size="sm"
            tone="danger">{#snippet glyph()}<WindowGlyph name="close" />{/snippet}</Tool
          >
        </span>
      </span>
    </header>
    <div class="mock-body">content</div>
  </div>
  <div class="glyph-row" aria-label="Window glyphs">
    {#each glyphs as g (g)}
      <span class="glyph-cell"><WindowGlyph name={g} /><span>{g}</span></span>
    {/each}
  </div>
  {@render code(`<Sheet title="q3-review.md" onclose={close} prev={…} next={…}>
  {#snippet glyph()}<FileIcon kind="markdown" size={16} />{/snippet}
  {#snippet meta()}Saved{/snippet}
  {#snippet actions()}<Tool icon={…} label="Empty trash" side="bottom" />{/snippet}
  …content…
</Sheet>`)}
  <ul class="rules">
    <li>
      Header: glyph · title · meta (save state) · actions · previous/next (j / k) · minimise (m) ·
      maximise (f) · close (Esc). No breadcrumb.
    </li>
    <li>
      Window controls use <code>WindowGlyph</code>, not the UI glyphs: one 16 px grid, one optical
      size, a 2 px round stroke. They sit as round paper buttons on a soft tray; close tints danger.
    </li>
    <li>
      A Sheet is a window's chrome: drag the header to move, edges to resize, to a screen edge to
      snap; minimise tucks it into the tray (bottom right). <code>size</code> (<code>reading</code>
      or <code>wide</code>) sets the body padding; <code>useWindow()</code> tells content whether its
      window is focused.
    </li>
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
    border-radius: var(--radius);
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
    border-radius: var(--radius);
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
  .slot[data-at='tl'],
  .slot[data-at='bl'] {
    grid-column: 1;
  }
  .slot[data-at='tc'] {
    grid-column: 2;
  }
  .slot[data-at='tr'],
  .slot[data-at='br'] {
    grid-column: 3;
  }
  .slot[data-at^='t'] {
    grid-row: 1;
  }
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
      radial-gradient(circle at 1px 1px, var(--color-border) 1px, transparent 0) 0 0 /
        var(--space-5) var(--space-5),
      var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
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
    border-radius: var(--radius);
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
    border-radius: var(--radius);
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
    border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
  }
  .mock-head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
    border-bottom: 1px solid var(--color-border);
  }
  .mock-glyph,
  .mock-tools {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    flex: none;
  }
  .mock-name {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
  }
  .mock-name h4 {
    font: var(--type-label);
  }
  .mock-meta {
    font: var(--type-caption);
    color: var(--color-fg-muted);
  }
  .glyph-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    color: var(--color-fg);
  }
  .glyph-cell {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    font: var(--type-caption);
    color: var(--color-fg-muted);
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
