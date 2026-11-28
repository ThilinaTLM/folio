<script lang="ts">
  import { Preferences, usePreference } from '@ui-sdk/svelte/preferences';
  import Clock from '@lucide/svelte/icons/clock';
  import Copy from '@lucide/svelte/icons/copy';
  import Download from '@lucide/svelte/icons/download';
  import FolderInput from '@lucide/svelte/icons/folder-input';
  import FolderPlus from '@lucide/svelte/icons/folder-plus';
  import House from '@lucide/svelte/icons/house';
  import LayoutGrid from '@lucide/svelte/icons/layout-grid';
  import Link from '@lucide/svelte/icons/link';
  import ListIcon from '@lucide/svelte/icons/list';
  import MoreHorizontal from '@lucide/svelte/icons/ellipsis';
  import Palette from '@lucide/svelte/icons/palette';
  import Pin from '@lucide/svelte/icons/pin';
  import Plus from '@lucide/svelte/icons/plus';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Upload from '@lucide/svelte/icons/upload';
  import Users from '@lucide/svelte/icons/users';
  import { Avatar, Badge, Breadcrumbs, Button, EmptyState, FileIcon, FolderIcon, FolderTree, Icon, List, ListItem, LogoMark, Menu, type MenuEntry, SearchInput, SegmentedControl } from '#lib/components/index.ts';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import Section from '#lib/design/Section.svelte';
  import { folderEntries, sampleTree, type Entry } from '#lib/design/sample.ts';
  import { viewPreference } from '#lib/preferences.ts';

  const view = usePreference(viewPreference);
  const pinned = folderEntries.filter((e) => e.pinned);
  const rest = folderEntries.filter((e) => !e.pinned);
  const folders = rest.filter((e) => e.type === 'folder');
  const files = rest.filter((e) => e.type === 'file');
  const selected = 'budget.csv';

  const newItems: MenuEntry[] = [
    { value: 'folder', label: 'Folder', icon: FolderPlus, shortcut: 'shift+n' },
    { value: 'upload', label: 'Upload files', icon: Upload, shortcut: 'mod+u' },
    { type: 'separator' },
    { type: 'label', label: 'From a template' },
    { value: 'markdown', label: 'Markdown document' },
    { value: 'excalidraw', label: 'Excalidraw scene' },
    { value: 'sheet', label: 'Sheet (CSV)' },
    { value: 'form', label: 'Form' },
  ];
  const folderMenu: MenuEntry[] = [
    { value: 'pin', label: 'Unpin', icon: Pin },
    { value: 'color', label: 'Color and emoji', icon: Palette },
    { value: 'move', label: 'Move to…', icon: FolderInput },
    { value: 'zip', label: 'Download as zip', icon: Download },
    { value: 'copy', label: 'Copy path', icon: Copy, shortcut: 'mod+shift+c' },
    { type: 'separator' },
    { value: 'trash', label: 'Move to trash', icon: Trash2, danger: true },
  ];

  function setView(value: string | null) {
    if (value === 'grid' || value === 'list') viewPreference.set(value, { reason: 'press' });
  }
</script>

{#snippet entryIcon(e: Entry, size: number)}
  {#if e.type === 'folder'}
    <FolderIcon {size} color={e.color} emoji={e.emoji} />
  {:else}
    <FileIcon kind={e.kind ?? 'file'} name={e.name} {size} />
  {/if}
{/snippet}

{#snippet entries(list: Entry[])}
  <ul class="entries" role="list">
    {#each list as e (e.name)}
      <li>
        <a
          href="#folder-view"
          class="entry"
          data-type={e.type}
          aria-current={e.name === selected ? 'true' : undefined}
        >
          <span class="entry-art">
            {@render entryIcon(e, e.type === 'folder' ? 44 : 48)}
          </span>
          <span class="entry-icon-sm">{@render entryIcon(e, 20)}</span>
          <span class="entry-text">
            <span class="entry-name">{e.name}</span>
            {#if e.description}<span class="entry-desc">{e.description}</span>{/if}
          </span>
          <span class="entry-meta">{e.meta}</span>
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

<PageHeader
  title="Patterns"
  lead="App screens composed from the primitives. Static, not wired to data. The grid/list toggle is a real ui-sdk preference (data-view) saved in localStorage."
/>

<Section
  id="folder-view"
  title="Folder view"
  description="The main screen. Pinned first, then folders, then files; the folder's README renders below. One primary action (New), everything else is quiet."
>
  <Preferences preferences={[viewPreference]}>
    <div class="app">
      <header class="topbar">
        <a class="brand" href="#folder-view"><LogoMark size={26} /><span>folio</span></a>
        <div class="search"><SearchInput placeholder="Search files and folders" shortcut="mod+k" /></div>
        <span class="grow"></span>
        <Avatar name="Thanh Le" size="sm" />
      </header>

      <aside class="side">
        <List aria-label="Places">
          <ListItem selected href="#folder-view">
            {#snippet leading()}<Icon icon={House} size="sm" />{/snippet}
            My files
          </ListItem>
          <ListItem href="#folder-view" meta="9">
            {#snippet leading()}<Icon icon={Users} size="sm" />{/snippet}
            Shared with links
          </ListItem>
          <ListItem href="#folder-view">
            {#snippet leading()}<Icon icon={Clock} size="sm" />{/snippet}
            Recent
          </ListItem>
          <ListItem href="#folder-view">
            {#snippet leading()}<Icon icon={Trash2} size="sm" />{/snippet}
            Trash
          </ListItem>
        </List>

        <h3 class="side-label">Pinned</h3>
        <List aria-label="Pinned">
          <ListItem href="#folder-view">
            {#snippet leading()}<FolderIcon size={16} color="pink" />{/snippet}
            acme
          </ListItem>
          <ListItem href="#folder-view">
            {#snippet leading()}<FolderIcon size={16} color="purple" />{/snippet}
            research
          </ListItem>
          <ListItem href="#folder-view">
            {#snippet leading()}<FileIcon kind="markdown" size={16} />{/snippet}
            q3-review.md
          </ListItem>
        </List>

        <h3 class="side-label">Folders</h3>
        <FolderTree nodes={sampleTree} current="/projects/acme" defaultExpanded={['/projects']} />

        <div class="side-foot">
          <span>2.4 GB of 10 GB</span>
          <span class="meter"><span style:width="24%"></span></span>
        </div>
      </aside>

      <main class="main">
        <Breadcrumbs
          items={[
            { label: 'My files', href: '#folder-view' },
            { label: 'projects', href: '#folder-view' },
            { label: 'acme' },
          ]}
        />

        <header class="folder-head">
          <FolderIcon size={48} color="pink" emoji="💼" open shared />
          <div class="folder-title">
            <h2>acme</h2>
            <p>Everything for the Acme engagement: reviews, diagrams and the onboarding form.</p>
            <div class="folder-meta">
              <Badge tone="accent" icon={Link}>Shared · comment</Badge>
              <span>11 items</span>
              <span>Updated 2h ago by claude-agent</span>
            </div>
          </div>
          <div class="actions">
            <Button icon={Share2}>Share</Button>
            <Menu items={folderMenu} icon={MoreHorizontal} iconOnly aria-label="More folder actions" align="end" />
            <Menu items={newItems} label="New" icon={Plus} variant="primary" align="end" />
          </div>
        </header>

        <div class="toolbar">
          <h3>Pinned</h3>
          <SegmentedControl
            size="sm"
            aria-label="View"
            value={view.current.value}
            onValueChange={setView}
            options={[
              { value: 'grid', label: 'Grid', icon: LayoutGrid },
              { value: 'list', label: 'List', icon: ListIcon },
            ]}
          />
        </div>
        {@render entries(pinned)}

        <h3 class="group-label">Folders</h3>
        {@render entries(folders)}

        <h3 class="group-label">Files</h3>
        {@render entries(files)}

        <article class="readme">
          <header>
            <FileIcon kind="markdown" size={16} />
            <span>README.md</span>
          </header>
          <div class="readme-body">
            <h4>Acme engagement</h4>
            <p>
              Agents publish here with <code>folio push</code>. Diagrams live in
              <code>architecture.excalidraw</code>; the onboarding form collects answers until Dec 31.
            </p>
          </div>
        </article>
      </main>
    </div>
  </Preferences>
</Section>

<Section
  id="empty-folder"
  title="Empty folder"
  description="Agents and people both fill folders, so the empty state shows the CLI command next to the upload button."
>
  <EmptyState
      title="Nothing in inbox yet"
      description="Drop files here, or publish from the command line. Everything lands in this folder."
    >
      {#snippet illustration()}<FolderIcon size={72} filled={false} color="teal" />{/snippet}
      {#snippet actions()}
        <Button variant="primary" icon={Upload}>Upload files</Button>
        <Button icon={FolderPlus}>New folder</Button>
      {/snippet}
      <code class="cli">$ folio push ./report.md /inbox/</code>
  </EmptyState>
</Section>

<style>
  /* ---------- app frame ---------- */
  .app {
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-bg);
    box-shadow: var(--shadow-md);
    overflow: hidden;
    min-height: 760px;
  }
  .topbar {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: var(--space-6);
    height: calc(var(--control-md) + var(--space-4));
    padding-inline: var(--space-4);
    border-bottom: 1px solid var(--color-border);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: calc(var(--sidebar-width) - var(--space-4) - var(--space-6));
    color: var(--color-fg);
    text-decoration: none;
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
  }
  .search {
    flex: 0 1 var(--width-form);
  }
  .grow {
    flex: 1;
  }

  /* ---------- sidebar ---------- */
  .side {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3);
    background: var(--color-bg-subtle);
    border-right: 1px solid var(--color-border);
  }
  .side-label {
    margin: var(--space-4) var(--space-2) var(--space-1);
    font: var(--type-caption);
    text-transform: uppercase;
    color: var(--color-fg-subtle);
  }
  .side-foot {
    margin-top: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-2);
    font: var(--type-caption);
    color: var(--color-fg-muted);
    font-variant-numeric: tabular-nums;
  }
  .meter {
    height: 6px;
    border-radius: var(--radius-full);
    background: var(--color-surface-active);
    overflow: hidden;
  }
  .meter span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--color-fg-muted);
  }

  /* ---------- main ---------- */
  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-6) var(--space-8) var(--space-3);
    min-width: 0;
  }
  .folder-head {
    display: flex;
    align-items: flex-start;
    gap: var(--space-4);
    padding-block: var(--space-2) var(--space-4);
  }
  .folder-title {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .folder-title h2 {
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
  }
  .folder-title p {
    color: var(--color-fg-muted);
    max-width: var(--width-reading);
  }
  .folder-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-3);
    margin-top: var(--space-1);
    font: var(--type-ui);
    color: var(--color-fg-subtle);
  }
  .actions {
    display: flex;
    gap: var(--space-2);
  }
  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .toolbar h3,
  .group-label {
    font: var(--type-label);
    color: var(--color-fg-muted);
  }
  .group-label {
    margin-top: var(--space-4);
  }

  /* ---------- entries: grid (default) ---------- */
  .entries {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-tile), 1fr));
    gap: var(--space-3);
  }
  .entry {
    position: relative;
    display: grid;
    grid-template-rows: auto auto auto;
    gap: var(--space-1);
    height: 100%;
    padding: var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: var(--shadow-sm);
    color: inherit;
    text-decoration: none;
    transition:
      box-shadow var(--duration-fast) var(--ease-standard),
      translate var(--duration-fast) var(--ease-standard),
      border-color var(--duration-fast) var(--ease-standard);
  }
  .entry:hover {
    box-shadow: var(--shadow-md);
    translate: 0 -1px;
  }
  .entry[aria-current] {
    border-color: var(--color-accent);
    box-shadow: 0 0 0 2px var(--color-accent-subtle), var(--shadow-sm);
  }
  .entry-art {
    display: grid;
    place-items: center;
    height: 96px;
    margin-bottom: var(--space-2);
    /* concentric: card radius minus the card padding */
    border-radius: var(--radius-md);
    background: var(--color-bg-subtle);
  }
  .entry[data-type='folder'] .entry-art {
    background: none;
    height: auto;
    place-items: start;
    margin-bottom: var(--space-3);
  }
  .entry-icon-sm {
    display: none;
  }
  .entry-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .entry-name {
    font: var(--type-label);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .entry-desc {
    font: var(--type-ui);
    color: var(--color-fg-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .entry-meta {
    font: var(--type-code);
    color: var(--color-fg-subtle);
  }

  /* ---------- entries: list ---------- */
  :global([data-view='list']) .entries {
    display: flex;
    flex-direction: column;
    gap: 0;
    padding: var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: var(--shadow-sm);
  }
  :global([data-view='list']) .entry {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    height: var(--control-md);
    padding: 0 var(--space-2);
    border: 0;
    border-radius: calc(var(--radius-lg) - var(--space-1));
    background: none;
    box-shadow: none;
  }
  :global([data-view='list']) .entry:hover {
    translate: none;
    background: var(--color-surface-hover);
  }
  :global([data-view='list']) .entry[aria-current] {
    background: var(--color-accent-subtle);
    box-shadow: none;
  }
  :global([data-view='list']) .entry-art {
    display: none;
  }
  :global([data-view='list']) .entry-icon-sm {
    display: inline-grid;
  }
  :global([data-view='list']) .entry-text {
    flex: 1;
    flex-direction: row;
    align-items: baseline;
    gap: var(--space-3);
  }
  :global([data-view='list']) .entry[aria-current] .entry-name {
    color: var(--color-accent-text);
  }

  /* ---------- README ---------- */
  .readme {
    margin-top: var(--space-6);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    box-shadow: var(--shadow-sm);
    overflow: hidden;
  }
  .readme header {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--color-border);
    font: var(--type-code);
    color: var(--color-fg-muted);
  }
  .readme-body {
    padding: var(--space-6) var(--space-6);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);

  }
  .readme-body h4 {
    font: var(--type-heading);
  }
  .readme-body code {
    font-family: var(--font-mono);
    padding-inline: var(--space-1);
    border-radius: var(--radius-sm);
    background: var(--color-bg-subtle);
  }

  /* ---------- empty ---------- */
  .cli {
    padding: var(--space-1) var(--space-3);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    font: var(--type-code);
    color: var(--color-fg-muted);
  }
</style>
