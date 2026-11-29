<script lang="ts">
  import {
    Check,
    Copy,
    CornerUpRight,
    Download,
    FolderPlus,
    Link,
    Lock,
    Monitor,
    Moon,
    More,
    Palette,
    Pencil,
    Search,
    Share,
    Sun,
    Trash,
    Upload,
    User,
  } from '#lib/icons/index.ts';
  import { toast } from '@ui-sdk/svelte/toast';
  import {
    Avatar,
    Badge,
    Banner,
    Breadcrumbs,
    Button,
    Card,
    ColorSchemeSwitch,
    CopyField,
    EmptyState,
    FileIcon,
    FolderIcon,
    Icon,
    IconButton,
    Kbd,
    LogoMark,
    Menu,
    type MenuEntry,
    Progress,
    SearchInput,
    SectionNav,
    SegmentedControl,
    Spinner,
    Table,
    TextField,
    Wordmark,
  } from '#lib/components/index.ts';
  import { displayKey } from '#lib/keys.ts';
  import CodeEditor from '#lib/app/viewers/CodeEditor.svelte';
  import ComponentDoc from '#lib/design/ComponentDoc.svelte';
  import PageHeader from '#lib/design/PageHeader.svelte';

  const variants = ['primary', 'secondary', 'ghost', 'danger'] as const;
  const tones = ['neutral', 'accent', 'success', 'warning', 'danger', 'info'] as const;
  const groups = [
    'Actions',
    'Inputs',
    'Overlays',
    'Navigation',
    'Feedback',
    'Data display',
    'Layout',
    'Icons and brand',
  ];
  const slug = (s: string) => s.toLowerCase().replace(/\s+/g, '-');

  const fileMenu: MenuEntry[] = [
    { type: 'label', label: 'File' },
    { value: 'rename', label: 'Rename', icon: Pencil, shortcut: 'f2' },
    { value: 'duplicate', label: 'Duplicate', icon: Copy, shortcut: 'mod+d' },
    { value: 'share', label: 'Share', icon: Share },
    {
      type: 'sub',
      label: 'Move to',
      icon: CornerUpRight,
      items: [
        { value: 'move-projects', label: 'projects' },
        { value: 'move-archive', label: 'archive' },
      ],
    },
    { type: 'separator' },
    { value: 'trash', label: 'Move to trash', icon: Trash, danger: true },
  ];

  const trail = [
    { label: 'Shared', href: '/design/components' },
    { label: 'acme', href: '/design/components' },
    { label: 'q3-review.md' },
  ];
  const longTrail = [
    { label: 'Shared', href: '/design/components' },
    { label: 'acme', href: '/design/components' },
    { label: 'reports', href: '/design/components' },
    { label: '2026', href: '/design/components' },
    { label: 'q3-review.md' },
  ];

  let name = $state('Ada Lovelace');
  let query = $state('');
  let view = $state<string | null>('grid');
  let scheme = $state<string | null>('system');
  let yamlSample = $state('title: Team notes\ntags:\n  - q3\n  - review\nowner ada\n');

  const rows = [
    { id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', role: 'admin', size: '12 KB' },
    { id: 'grace', name: 'Grace Hopper', email: 'grace@example.com', role: 'member', size: '4 KB' },
    { id: 'alan', name: 'Alan Turing', email: 'alan@example.com', role: 'member', size: '128 KB' },
  ];
</script>

<PageHeader
  title="Components"
  lead="Every primitive the app ships, and only those: one wrapper per component in src/lib/components, built on ui-sdk parts, styled with semantic tokens in components.css. Each entry says where the app uses it and shows only the variants in use. The canvas kit (islands, tools, sheets, flyouts) is on /design/canvas."
>
  <nav class="jump" aria-label="Component groups">
    {#each groups as group (group)}
      <Button variant="ghost" size="sm" href="#{slug(group)}">{group}</Button>
    {/each}
  </nav>
</PageHeader>

<!-- =============================== ACTIONS =============================== -->
<div class="group" id="actions">
  <h2>Actions</h2>

  <ComponentDoc
    title="Button"
    note="One primary per view. Press deepens the fill; nothing moves. Danger is tinted, so it can't be mistaken for the primary action. An async onclick shows the spinner by itself; href renders a link with the same look."
    imports="import {'{'} Button {'}'} from '#lib/components/index.ts'"
    usedIn="login, invite, Admin, Trash, Profile, Password, PublicFolder, ShareFlyout, MoveFlyout, Confirm, Flyout, ContentState, NotFound, SyncStatus"
  >
    <div class="matrix">
      {#each variants as variant (variant)}
        <div class="row">
          <span class="label">{variant}</span>
          <Button {variant}>Button</Button>
          <Button {variant} size="sm">Small</Button>
          <Button {variant} icon={Upload}>Upload</Button>
          <Button {variant} disabled>Disabled</Button>
        </div>
      {/each}
      <div class="row">
        <span class="label">states</span>
        <Button variant="primary" loading>Saving</Button>
        <Button icon={Download} onclick={() => new Promise((r) => setTimeout(r, 1500))}
          >Async click</Button
        >
        <Button href="/design">As a link</Button>
        <Button type="submit" variant="primary">Submit</Button>
      </div>
      <div class="row">
        <span class="label">icon only</span>
        <Button iconOnly icon={Trash} aria-label="Delete" variant="danger" size="sm" />
        <Button iconOnly icon={Link} aria-label="Copy link" size="sm" />
      </div>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="IconButton"
    note="A ghost square button for one icon. label is required: it becomes the aria-label."
    imports="import {'{'} IconButton {'}'} from '#lib/components/index.ts'"
    usedIn="UploadTray (dismiss), PublicFolder (download)"
  >
    <div class="row">
      <IconButton icon={Download} label="Download" size="sm" />
      <IconButton icon={Trash} label="Delete" />
    </div>
  </ComponentDoc>
</div>

<!-- =============================== INPUTS =============================== -->
<div class="group" id="inputs">
  <h2>Inputs</h2>

  <ComponentDoc
    title="TextField"
    note="Label, description and error are wired to the input by Field. 36px, or 28px (size sm) inside flyouts. Native attributes are forwarded; bind:ref gives the element."
    imports="import {'{'} TextField {'}'} from '#lib/components/index.ts'"
    usedIn="login, invite, Profile, Password, Admin (invite), ShareFlyout, PublicFolder (new folder)"
  >
    <div class="grid">
      <TextField label="Name" bind:value={name} autocomplete="name" />
      <TextField
        label="Email"
        value="ada@example.com"
        readOnly
        description="Your email is your sign-in."
      />
      <TextField label="Password" type="password" error="At least 12 characters." />
      <TextField aria-label="Folder name" size="sm" placeholder="Folder name" />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="SearchInput"
    note="Search icon and a clear button once there is text. No visible label: label names it."
    imports="import {'{'} SearchInput {'}'} from '#lib/components/index.ts'"
    usedIn="MoveFlyout"
  >
    <div class="narrow">
      <SearchInput
        bind:value={query}
        size="sm"
        label="Search folders"
        placeholder="Search folders"
      />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="SegmentedControl"
    note="A small set of mutually exclusive views or settings that apply at once. The indicator, a paper tile with a hairline, slides between items. Always size sm in the app."
    imports="import {'{'} SegmentedControl {'}'} from '#lib/components/index.ts'"
    usedIn="Appearance (scheme, window opening), PublicFolder (grid / list), ColorSchemeSwitch"
  >
    <div class="row">
      <SegmentedControl
        aria-label="View"
        size="sm"
        bind:value={view}
        options={[
          { value: 'grid', label: 'Grid' },
          { value: 'list', label: 'List' },
        ]}
      />
      <SegmentedControl
        aria-label="Color scheme"
        size="sm"
        bind:value={scheme}
        options={[
          { value: 'system', label: 'System', icon: Monitor },
          { value: 'light', label: 'Light', icon: Sun },
          { value: 'dark', label: 'Dark', icon: Moon },
        ]}
      />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="CodeEditor"
    note="CodeMirror 6 themed with the tokens. language: markdown, html, yaml or text. errorLines tints lines with the danger color (line 5 is not valid YAML)."
    imports="import CodeEditor from '#lib/app/viewers/CodeEditor.svelte'"
    usedIn="MarkdownEditor, HtmlEditor, SourcePreview"
  >
    <div class="editor-demo">
      <CodeEditor
        bind:value={yamlSample}
        language="yaml"
        label="YAML example"
        errorLines={[5]}
        autofocus={false}
      />
    </div>
  </ComponentDoc>
</div>

<!-- =============================== OVERLAYS =============================== -->
<div class="group" id="overlays">
  <h2>Overlays</h2>

  <ComponentDoc
    title="Menu"
    note="Data-driven: pass items with icon, shortcut (display only), danger, labels, separators and submenus. Rows are the shared row primitive, 32px in popups. Danger rows are tinted, never solid. Entries with a group render as an ActionGrid (see /design/canvas). app/ContextMenu opens the same entries at the pointer."
    imports="import {'{'} Menu, type MenuEntry {'}'} from '#lib/components/index.ts'"
    usedIn="Tool (menu prop), Breadcrumbs (collapsed middle), Admin (row actions), app/ContextMenu"
  >
    <div class="row">
      <Menu
        icon={More}
        iconOnly
        variant="ghost"
        size="sm"
        aria-label="Actions for q3-review.md"
        align="end"
        items={fileMenu}
        onAction={(value) => toast(`Chose: ${value}`)}
      />
      <span class="hint">The app's only trigger style: a small ghost icon button.</span>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Toast"
    note="Fire from anywhere with toast() from @ui-sdk/svelte/toast; the region is mounted once by Toaster in the root layout. Pass an action for Undo."
    imports="import {'{'} toast {'}'} from '@ui-sdk/svelte/toast'"
    usedIn="store (sync errors, undo), Trash, Shared, Admin, Password, CopyField, uploads"
  >
    <div class="row">
      <Button onclick={() => toast('Saved', { description: 'q3-review.md' })}>Default</Button>
      <Button
        onclick={() =>
          toast('Moved to trash', {
            action: { label: 'Undo', onAction: () => toast.success('Restored') },
          })}>With action</Button
      >
      <Button icon={Check} onclick={() => toast.success('Link copied')}>Success</Button>
      <Button onclick={() => toast.info('3 new files')}>Info</Button>
      <Button onclick={() => toast.warning('File is large')}>Warning</Button>
      <Button
        onclick={() => toast.error('Could not save', { description: 'Check your connection.' })}
        >Error</Button
      >
    </div>
  </ComponentDoc>
</div>

<!-- =============================== NAVIGATION =============================== -->
<div class="group" id="navigation">
  <h2>Navigation</h2>

  <ComponentDoc
    title="SectionNav, List, ListItem"
    note="A nav landmark around List and link ListItems; current is the active href and gets accent-subtle with accent text. With responsive it becomes a scrolling row on narrow screens."
    imports="import {'{'} SectionNav {'}'} from '#lib/components/index.ts'"
    usedIn="Settings, this site's sidebar"
  >
    <div class="narrow">
      <SectionNav
        aria-label="Example sections"
        current="/design/components"
        items={[
          { href: '/design/components', label: 'Profile', icon: User },
          { href: '/design/spacing', label: 'Password', icon: Lock },
          { href: '/design/color', label: 'Appearance', icon: Palette },
        ]}
      />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Breadcrumbs"
    note="The current page is plain text. More than 4 items collapse the middle into a menu."
    imports="import {'{'} Breadcrumbs {'}'} from '#lib/components/index.ts'"
    usedIn="PublicFolder"
  >
    <Breadcrumbs items={trail} />
    <Breadcrumbs items={longTrail} />
  </ComponentDoc>
</div>

<!-- =============================== FEEDBACK =============================== -->
<div class="group" id="feedback">
  <h2>Feedback</h2>

  <ComponentDoc
    title="Banner"
    note="An inline message that stays until it's resolved: tinted fill, status icon, no border. Use a toast for something that passes."
    imports="import {'{'} Banner {'}'} from '#lib/components/index.ts'"
    usedIn="login (rate limit, errors)"
  >
    <div class="stack">
      <Banner tone="info" title="Check your inbox">We sent a sign-in link.</Banner>
      <Banner tone="warning" title="Too many attempts">Try again in a few minutes.</Banner>
      <Banner tone="danger" title="Could not sign in">Check your email and password.</Banner>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Spinner, Progress"
    note="Spinner for short unknown waits (loading a file, an editor booting). Progress when you know how far along it is; null is indeterminate."
    imports="import {'{'} Spinner, Progress {'}'} from '#lib/components/index.ts'"
    usedIn="ContentState, DrawioEditor, ExcalidrawEditor, SyncStatus · UploadTray"
  >
    <div class="row">
      <span class="label">spinner</span>
      <Spinner />
      <Spinner size="md" label="Loading" />
    </div>
    <div class="stack narrow">
      <Progress aria-label="Uploading budget.csv" size="sm" value={60} />
      <Progress aria-label="Uploaded" size="sm" value={100} />
      <Progress aria-label="Waiting" size="sm" value={null} />
    </div>
  </ComponentDoc>
</div>

<!-- =============================== DATA DISPLAY =============================== -->
<div class="group" id="data-display">
  <h2>Data display</h2>

  <ComponentDoc
    title="Badge"
    note="A short status. Tinted by tone; the dot variant for state in table rows. Tones carry meaning, so don't use them for decoration."
    imports="import {'{'} Badge {'}'} from '#lib/components/index.ts'"
    usedIn="Admin (roles, invite state), Shared (permission, expiry), PublicBar"
  >
    <div class="row">
      <span class="label">tones</span>
      {#each tones as tone (tone)}<Badge {tone}>{tone}</Badge>{/each}
    </div>
    <div class="row">
      <span class="label">dot</span>
      {#each tones as tone (tone)}<Badge {tone} dot>{tone}</Badge>{/each}
    </div>
    <div class="row">
      <span class="label">icon</span>
      <Badge tone="accent" icon={Pencil}>Can edit</Badge>
      <Badge tone="warning" icon={Check}>Expires soon</Badge>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Table"
    note="Plain thead/tbody markup in a bordered, scrolling card; the header sticks. dense = 28px rows. Cells: data-mono, data-muted, data-align=&quot;end&quot;."
    imports="import {'{'} Table {'}'} from '#lib/components/index.ts'"
    usedIn="Admin (users, invites), Shared, Trash"
  >
    <Table dense aria-label="Users">
      <thead>
        <tr
          ><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th
            scope="col"
            data-align="end">Size</th
          ></tr
        >
      </thead>
      <tbody>
        {#each rows as r (r.id)}
          <tr>
            <td><span class="who"><Avatar name={r.name} size="sm" />{r.name}</span></td>
            <td data-mono data-muted>{r.email}</td>
            <td><Badge tone={r.role === 'admin' ? 'accent' : 'neutral'}>{r.role}</Badge></td>
            <td data-align="end" data-muted>{r.size}</td>
          </tr>
        {/each}
      </tbody>
    </Table>
  </ComponentDoc>

  <ComponentDoc
    title="Avatar"
    note="Initials on a color picked deterministically from the folder palette, so a person always gets the same one. 20 / 28 / 40 px."
    imports="import {'{'} Avatar {'}'} from '#lib/components/index.ts'"
    usedIn="Shell (account tool), Admin, Profile, invite"
  >
    <div class="row">
      <Avatar name="Ada Lovelace" size="sm" />
      <Avatar name="Grace Hopper" />
      <Avatar name="Alan Turing" size="lg" />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Kbd, CopyField"
    note="Kbd shows key text in a hairline keycap; format chords with displayKey(). CopyField is a value with a copy button that says Copied inline; tone=&quot;warning&quot; frames a one-time link."
    imports="import {'{'} Kbd, CopyField {'}'} from '#lib/components/index.ts'"
    usedIn="Shortcuts, Prompt · Admin (invite link)"
  >
    <div class="row">
      <Kbd>{displayKey('mod+k')}</Kbd>
      <Kbd>g</Kbd><Kbd>t</Kbd>
      <Kbd>esc</Kbd>
    </div>
    <CopyField
      text="https://folio.example.dev/invite/inv_8Kd2Lm4Rt9Vx"
      tone="warning"
      aria-label="Invite link"
    />
  </ComponentDoc>
</div>

<!-- =============================== LAYOUT =============================== -->
<div class="group" id="layout">
  <h2>Layout</h2>

  <ComponentDoc
    title="Card"
    note="Flat paper with a 1px border, no shadow. padding: card (--space-4, default) or panel (--space-6, auth card)."
    imports="import {'{'} Card {'}'} from '#lib/components/index.ts'"
    usedIn="AuthLayout, Profile, Password, Appearance"
  >
    <div class="grid">
      <Card>
        <div class="card-body">
          <strong>Card</strong>
          <span class="hint">A settings section.</span>
        </div>
      </Card>
      <Card padding="panel">
        <div class="card-body">
          <strong>padding="panel"</strong>
          <span class="hint">The sign-in card.</span>
        </div>
      </Card>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="EmptyState"
    note="Title, one sentence, one or two actions. An icon in a paper tile, or an illustration like a folder or file icon."
    imports="import {'{'} EmptyState {'}'} from '#lib/components/index.ts'"
    usedIn="Trash, Shared, Recent, Admin, NotFound, ShareNotFound, PublicFolder, ContentState, GenericViewer"
  >
    <div class="grid two">
      <EmptyState
        icon={Link}
        title="No shared links"
        description="Share a file or folder and its link shows up here."
      />
      <EmptyState
        title="This folder is empty"
        description="Drop files here or create something new."
      >
        {#snippet illustration()}<FolderIcon color="blue" size={48} />{/snippet}
        {#snippet actions()}
          <Button variant="primary" icon={Upload}>Upload</Button>
          <Button icon={FolderPlus}>New folder</Button>
        {/snippet}
      </EmptyState>
    </div>
  </ComponentDoc>
</div>

<!-- =============================== ICONS AND BRAND =============================== -->
<div class="group" id="icons-and-brand">
  <h2>Icons and brand</h2>

  <ComponentDoc
    title="Icon"
    note="Line glyphs from lib/icons: one 1.5 line, no fills. 16 px in controls and rows, 20 px standalone. The full set is on /design/kinds."
    imports="import {'{'} Icon {'}'} from '#lib/components/index.ts'"
    usedIn="everywhere"
  >
    <div class="row">
      <Icon icon={Search} /><Icon icon={Share} /><Icon icon={Trash} />
      <Icon icon={Search} size="md" /><Icon icon={Share} size="md" /><Icon icon={Trash} size="md" />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="FileIcon, FolderIcon"
    note="A sheet filled with the kind color plus a glyph, and a pocket folder in the folder palette (emoji, shared and pinned badges at 24 px and up)."
    imports="import {'{'} FileIcon, FolderIcon {'}'} from '#lib/components/index.ts'"
    usedIn="ItemIcon (graph, lists), FileSheet, GenericViewer, PublicFile, PublicFolder, MoveFlyout"
  >
    <div class="row">
      <FileIcon kind="markdown" size={32} />
      <FileIcon kind="sheet" size={32} />
      <FileIcon kind="excalidraw" size={32} />
      <FileIcon kind="file" name="photo.png" size={32} />
      <FolderIcon size={32} />
      <FolderIcon color="pink" size={32} filled />
      <FolderIcon color="teal" size={32} emoji="🚀" shared />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="LogoMark, Wordmark, ColorSchemeSwitch"
    note="The brand marks, and the System / Light / Dark switch for pages outside the canvas."
    imports="import {'{'} LogoMark, Wordmark, ColorSchemeSwitch {'}'} from '#lib/components/index.ts'"
    usedIn="AuthLayout, Places, PublicBar, ShareNotFound, root layout"
  >
    <div class="row">
      <LogoMark size={40} />
      <Wordmark size="title" />
      <ColorSchemeSwitch />
    </div>
  </ComponentDoc>
</div>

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
    gap: var(--space-12);
    scroll-margin-top: calc(var(--control-md) + var(--space-8));
  }
  .group > h2 {
    font: var(--type-title);
    letter-spacing: var(--tracking-display);
    padding-bottom: var(--space-3);
    border-bottom: 1px solid var(--color-border);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }
  .matrix,
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .label {
    min-width: 7.5rem; /* label column of this docs page */
    font: var(--type-caption);
    text-transform: uppercase;
    color: var(--color-fg-subtle);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--width-tile), 1fr));
    gap: var(--space-6);
  }
  .grid.two {
    grid-template-columns: repeat(auto-fit, minmax(var(--width-form), 1fr));
  }
  .narrow {
    max-width: var(--width-panel);
  }
  .editor-demo {
    height: var(--width-panel); /* a fixed-height box for the editor */
  }
  .hint {
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .card-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .who {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }
</style>
