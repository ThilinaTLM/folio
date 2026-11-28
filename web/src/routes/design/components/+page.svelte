<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Bold from '@lucide/svelte/icons/bold';
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import CornerUpRight from '@lucide/svelte/icons/corner-up-right';
  import Download from '@lucide/svelte/icons/download';
  import Eye from '@lucide/svelte/icons/eye';
  import Grid2x2 from '@lucide/svelte/icons/grid-2x2';
  import History from '@lucide/svelte/icons/history';
  import Italic from '@lucide/svelte/icons/italic';
  import Link2 from '@lucide/svelte/icons/link-2';
  import List_ from '@lucide/svelte/icons/list';
  import Mail from '@lucide/svelte/icons/mail';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import Search from '@lucide/svelte/icons/search';
  import Settings from '@lucide/svelte/icons/settings';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Star from '@lucide/svelte/icons/star';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Code from '@lucide/svelte/icons/code';
  import { toast } from '@ui-sdk/svelte/toast';
  import { Avatar, AvatarGroup, Badge, Banner, Breadcrumbs, Button, ButtonGroup, Card, Checkbox, ColorSchemeSwitch, Combobox, ConfirmDialog, ContextMenu, CopyField, Dialog, Disclosure, Drawer, EmptyState, FileIcon, FolderIcon, FolderTree, Icon, IconButton, Kbd, List, ListItem, LogoMark, Menu, type MenuEntry, Popover, Progress, RadioGroup, SearchInput, SectionLabel, SectionNav, SegmentedControl, Select, Separator, Skeleton, Slider, SortHeader, Spinner, Switch, Table, Tabs, Tag, TextField, Textarea, Tooltip, Wordmark } from '#lib/components/index.ts';
  import CodeEditor from '#lib/app/viewers/CodeEditor.svelte';
  import ComponentDoc from '#lib/design/ComponentDoc.svelte';
  import PageHeader from '#lib/design/PageHeader.svelte';
  import { sampleTree } from '#lib/design/sample.ts';

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const variants = ['primary', 'secondary', 'ghost', 'danger', 'danger-solid'] as const;
  const sizes = ['sm', 'md'] as const;
  const tones = ['neutral', 'accent', 'success', 'warning', 'danger', 'info'] as const;

  const groups = [
    'Actions',
    'Inputs',
    'Selection',
    'Overlays',
    'Navigation',
    'Feedback',
    'Data display',
    'Data tables',
    'Layout',
  ];
  const slug = (s: string) => s.toLowerCase().replace(/\s+/g, '-');

  const roles = [
    { value: 'viewer', label: 'Viewer' },
    { value: 'commenter', label: 'Commenter' },
    { value: 'editor', label: 'Editor' },
    { value: 'owner', label: 'Owner', disabled: true },
  ];
  const people = [
    { value: 'ada', label: 'Ada Lovelace' },
    { value: 'grace', label: 'Grace Hopper' },
    { value: 'alan', label: 'Alan Turing' },
    { value: 'katherine', label: 'Katherine Johnson' },
    { value: 'margaret', label: 'Margaret Hamilton' },
  ];
  const team = [
    { name: 'Ada Lovelace' },
    { name: 'Grace Hopper' },
    { name: 'Alan Turing' },
    { name: 'Katherine Johnson' },
    { name: 'Margaret Hamilton' },
    { name: 'Dorothy Vaughan' },
  ];

  const fileMenu: MenuEntry[] = [
    { type: 'label', label: 'File' },
    { value: 'rename', label: 'Rename', icon: Pencil, shortcut: 'f2' },
    { value: 'duplicate', label: 'Duplicate', icon: Copy, shortcut: 'mod+d' },
    { value: 'share', label: 'Share', icon: Share2 },
    {
      type: 'sub',
      label: 'Move to',
      icon: CornerUpRight,
      items: [
        { value: 'move-projects', label: 'projects' },
        { value: 'move-research', label: 'research' },
        { value: 'move-archive', label: 'archive' },
      ],
    },
    { type: 'separator' },
    { value: 'trash', label: 'Move to trash', icon: Trash2, danger: true },
  ];

  const pageTabs = [
    { value: 'preview', label: 'Preview', icon: Eye },
    { value: 'source', label: 'Source', icon: Code },
    { value: 'history', label: 'History', icon: History, count: 12 },
    { value: 'locked', label: 'Locked', disabled: true },
  ];
  const panelTabs = [
    { value: 'all', label: 'All', count: 24 },
    { value: 'mine', label: 'Mine', count: 6 },
    { value: 'shared', label: 'Shared', count: 3 },
  ];

  const trail = [
    { label: 'Home', href: '/design' },
    { label: 'projects', href: '/design/components' },
    { label: 'acme', href: '/design/components' },
    { label: 'q3-review.md' },
  ];
  const longTrail = [
    { label: 'Home', href: '/design' },
    { label: 'projects', href: '/design/components' },
    { label: 'acme', href: '/design/components' },
    { label: 'reports', href: '/design/components' },
    { label: '2026', href: '/design/components' },
    { label: 'q3-review.md' },
  ];

  let name = $state('Q3 review');
  let query = $state('');
  let search2 = $state('design');
  let notify = $state(true);
  let terms = $state<boolean | 'indeterminate'>('indeterminate');
  let plan = $state<string | null>('team');
  let layout = $state<string | null>('grid');
  let align = $state<string | null>('left');
  let volume = $state(40);
  let person = $state<string | null>('grace');
  let tabValue = $state<string | null>('preview');
  let newFolderOpen = $state(false);
  let selectedFile = $state('/q3-review.md');
  let tags = $state(['design', 'q3', 'review']);
  let banner = $state(true);
  let dialogName = $state('');
  let ctxOpen = $state(false);
  let tileChoice = $state<string | null>('weekly');
  let tileChecked = $state<boolean | 'indeterminate'>(true);
  let yamlSample = $state('title: Team survey\nquestions:\n  - id: name\n    type: short_text\n    label: Your name\n  - id: mood\n    type bad line\n');
  let docPath = $state('/design/components');
  let sortKey = $state<'name' | 'size'>('name');
  let sortDir = $state<'asc' | 'desc'>('asc');
  let pickedRow = $state<string | null>('tokens');
  const rows = [
    { id: 'tokens', name: 'CI token', owner: 'tlm', size: 12 },
    { id: 'deploy', name: 'Deploy key', owner: 'agent-1', size: 4 },
    { id: 'share', name: 'Shared link', owner: 'grace', size: 128 },
    { id: 'form', name: 'Feedback form', owner: 'tlm', size: 31 },
  ];
  const sortedRows = $derived(
    [...rows].sort((a, b) => (sortKey === 'size' ? a.size - b.size : a.name.localeCompare(b.name)) * (sortDir === 'asc' ? 1 : -1)),
  );
  function sortBy(key: 'name' | 'size') {
    if (sortKey === key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
    else {
      sortKey = key;
      sortDir = 'asc';
    }
  }

  const files = [
    { path: '/q3-review.md', name: 'q3-review.md', kind: 'markdown', size: '12 KB' },
    {
      path: '/architecture.excalidraw',
      name: 'architecture.excalidraw',
      kind: 'excalidraw',
      size: '84 KB',
    },
    { path: '/budget.csv', name: 'budget.csv', kind: 'sheet', size: '2.1 MB' },
    { path: '/signup.form.yaml', name: 'signup.form.yaml', kind: 'form', size: '3 KB' },
  ] as const;
</script>

<PageHeader
  title="Components"
  lead="The primitive set: one wrapper per component in src/lib/components, built on ui-sdk parts, styled with semantic tokens in components.css. Hover, focus, press and open everything."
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
    note="One primary per view. Solid buttons press down 1px and spring back. Danger is a tinted button; the solid one only appears in confirmation dialogs."
    imports="import {'{'} Button {'}'} from '#lib/components/index.ts'"
  >
    <div class="matrix">
      {#each variants as variant (variant)}
        <div class="row">
          <span class="label">{variant}</span>
          {#each sizes as size (size)}
            <Button {variant} {size}>{size === 'md' ? 'Button' : size.toUpperCase()}</Button>
          {/each}
          <Button {variant} icon={Plus}>New</Button>
          <Button {variant} iconEnd={ArrowRight}>Next</Button>
          <Button {variant} disabled>Disabled</Button>
        </div>
      {/each}
    </div>
    <Separator />
    <div class="row">
      <span class="label">states</span>
      <Button variant="primary" loading>Loading</Button>
      <Button variant="secondary" loading>Loading</Button>
      <Button
        variant="primary"
        icon={Download}
        onclick={() => wait(1500)}
        pendingAnnouncement="Exporting">Async click</Button
      >
      <Button href="/design" iconEnd={ArrowRight}>As a link</Button>
      <Button variant="primary" href="/design">Primary link</Button>
    </div>
    <div class="row">
      <span class="label">icon only</span>
      <Button iconOnly icon={Plus} aria-label="New file" variant="primary" size="sm" />
      <Button iconOnly icon={Plus} aria-label="New file" variant="primary" />
      <Button iconOnly icon={Settings} aria-label="Settings" />
      <Button iconOnly icon={Trash2} aria-label="Delete" variant="danger" />
      <Button iconOnly icon={Trash2} aria-label="Delete" variant="ghost" />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="ButtonGroup"
    note="Attached joins buttons into one segmented block; detached only shares the gap. Name the group with label."
    imports="import {'{'} ButtonGroup, Button {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <ButtonGroup label="Zoom">
        <Button iconOnly icon={Plus} aria-label="Zoom in" />
        <Button>100%</Button>
        <Button iconOnly icon={Settings} aria-label="Zoom settings" />
      </ButtonGroup>
      <ButtonGroup label="Save" attached={false}>
        <Button>Cancel</Button>
        <Button variant="primary">Save</Button>
      </ButtonGroup>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="IconButton"
    note="Square button for a single Lucide icon. label is required: it becomes the aria-label. Ghost by default. onclick may return anything (a promise shows the loading state). Wrap in Tooltip with the child snippet for a real tooltip."
    imports="import {'{'} IconButton {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <IconButton icon={Star} label="Star" size="sm" />
      <IconButton icon={Star} label="Star" />
      <IconButton icon={Copy} label="Copy" variant="secondary" />
      <IconButton icon={Plus} label="Add" variant="primary" />
      <IconButton icon={Trash2} label="Delete" variant="danger" />
      <IconButton icon={Trash2} label="Delete" disabled />
    </div>
  </ComponentDoc>
</div>

<!-- =============================== INPUTS =============================== -->
<div class="group" id="inputs">
  <h2>Inputs</h2>

  <ComponentDoc
    title="TextField"
    note="Label, description and error are wired to the control by Field. A leading Lucide icon and a trailing slot (Kbd, unit) sit inside the box. Fields are 28 or 36 px. Native attributes (id, min, max, inputmode, spellcheck, onblur, onkeydown, data-*) are forwarded, and bind:ref gives you the element."
    imports="import {'{'} TextField, Field {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid">
      <TextField
        label="Name"
        description="Shown in listings."
        bind:value={name}
        placeholder="Untitled"
        clearable
      />
      <TextField
        label="Email"
        type="email"
        required
        icon={Mail}
        placeholder="you@example.com"
        description="Required field."
      />
      <TextField label="Slug" value="acme!" error="Only lowercase letters, numbers and dashes." />
      <TextField label="Command" icon={Search} placeholder="Type a command">
        {#snippet trailing()}<Kbd>⌘K</Kbd>{/snippet}
      </TextField>
      <TextField label="Disabled" value="Can't edit" disabled />
      <TextField label="Read-only" value="folio.example.dev" readOnly />
    </div>
    <Separator />
    <div class="row">
      <span class="label">sizes</span>
      <TextField aria-label="Small" size="sm" placeholder="Small, 28" />
      <TextField aria-label="Medium" placeholder="Medium, 36" />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Textarea"
    note="Same box as the text field, resizable vertically; forwards native attributes and supports bind:ref. Pass multiline to TextField for the same thing."
    imports="import {'{'} Textarea {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid">
      <Textarea
        label="Description"
        description="Markdown, one line."
        placeholder="What's in this folder?"
      />
      <Textarea
        label="Comment"
        value="Looks great."
        error="Comments can't be edited after 5 minutes."
      />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="CodeEditor"
    note="CodeMirror 6 themed with the tokens (app/viewers/CodeEditor.svelte). language: markdown, html, yaml or text. errorLines marks lines with the danger tint (line 7 below is not valid YAML)."
    imports="import CodeEditor from '#lib/app/viewers/CodeEditor.svelte'"
  >
    <div class="editor-demo">
      <CodeEditor bind:value={yamlSample} language="yaml" label="YAML example" errorLines={[7]} autofocus={false} />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="SearchInput"
    note="Lucide search icon, a clear button once there is text, and an optional shortcut hint (shown as ⌘K or Ctrl K per platform). It displays the hint; binding the key is up to you."
    imports="import {'{'} SearchInput {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid">
      <SearchInput bind:value={query} shortcut="mod+k" placeholder="Search files" />
      <SearchInput bind:value={search2} placeholder="Search" />
      <SearchInput size="sm" placeholder="Small" shortcut="mod+k" />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Select"
    note="A closed list of choices. Arrow keys, typeahead and Escape come from ui-sdk. For long or searchable lists use Combobox."
    imports="import {'{'} Select {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid">
      <Select label="Permission" options={roles} placeholder="Choose a permission" />
      <Select
        label="With value"
        options={roles}
        value="commenter"
        description="Owner is disabled."
      />
      <Select label="Error" options={roles} error="Pick a permission." />
      <Select label="Disabled" options={roles} value="viewer" disabled />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Combobox"
    note="Type to filter, arrow keys to move, Enter to choose. The text field and list share the Select look."
    imports="import {'{'} Combobox {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid">
      <Combobox label="Assignee" options={people} bind:value={person} placeholder="Find a person" />
      <Combobox
        label="Reviewer"
        options={people}
        placeholder="Find a person"
        description="Empty until you choose."
      />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Slider"
    note="A single value on a track. The thumb springs on hover and press; the value is mono and tabular."
    imports="import {'{'} Slider {'}'} from '#lib/components/index.ts'"
  >
    <div class="narrow"><Slider label="Preview size" bind:value={volume} /></div>
  </ComponentDoc>
</div>

<!-- =============================== SELECTION =============================== -->
<div class="group" id="selection">
  <h2>Selection</h2>

  <ComponentDoc
    title="Checkbox & Switch"
    note="Checkbox for a choice in a form, Switch for something that takes effect at once. Both pop with the spring and take an optional description."
    imports="import {'{'} Checkbox, Switch {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid">
      <div class="stack">
        <Switch bind:checked={notify}>Notify on comments</Switch>
        <Switch checked={true} description="Anyone with the link can view.">Link sharing</Switch>
        <Switch checked={true} disabled>On, disabled</Switch>
        <Switch checked={false} disabled>Off, disabled</Switch>
      </div>
      <div class="stack">
        <Checkbox bind:checked={terms}>Mixed (click to cycle)</Checkbox>
        <Checkbox checked={true} description="Applies to all subfolders."
          >Include subfolders</Checkbox
        >
        <Checkbox checked={false}>Unchecked</Checkbox>
        <Checkbox checked={true} disabled>Disabled</Checkbox>
      </div>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="RadioGroup"
    note="Pick one of a few options. One tab stop; arrow keys move the selection. Options can carry a description."
    imports="import {'{'} RadioGroup {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid">
      <RadioGroup
        label="Plan"
        bind:value={plan}
        options={[
          { value: 'free', label: 'Free', description: 'One workspace, 100 files.' },
          { value: 'team', label: 'Team', description: 'Unlimited files and members.' },
          { value: 'ent', label: 'Enterprise', disabled: true },
        ]}
      />
      <RadioGroup
        label="Visibility"
        orientation="horizontal"
        value="private"
        options={[
          { value: 'private', label: 'Private' },
          { value: 'team', label: 'Team' },
          { value: 'public', label: 'Public' },
        ]}
      />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Choice tiles"
    note="variant=&quot;tile&quot; on RadioGroup and Checkbox turns each option into a full-width tappable card row. Used by guest forms, where the whole row must be the tap target."
    imports="import {'{'} RadioGroup, Checkbox {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid two">
      <RadioGroup
        variant="tile"
        aria-labelledby="tile-q"
        bind:value={tileChoice}
        options={[
          { value: 'daily', label: 'Daily' },
          { value: 'weekly', label: 'Weekly', description: 'Most teams pick this.' },
          { value: 'never', label: 'Never' },
        ]}
      />
      <div class="stack">
        <Checkbox variant="tile" bind:checked={tileChecked}>Email me a copy</Checkbox>
        <Checkbox variant="tile" checked={false}>Add me to the newsletter</Checkbox>
      </div>
    </div>
    <p class="hint" id="tile-q">Radio tiles name their group with aria-labelledby when there is no label.</p>
  </ComponentDoc>

  <ComponentDoc
    title="SegmentedControl"
    note="Switch between a few views of the same content. The thumb springs to the new option. Icon-only options need an aria-label (the value is used)."
    imports="import {'{'} SegmentedControl {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <SegmentedControl
        aria-label="Layout"
        bind:value={layout}
        options={[
          { value: 'grid', label: 'Grid', icon: Grid2x2 },
          { value: 'list', label: 'List', icon: List_ },
          { value: 'board', label: 'Board', disabled: true },
        ]}
      />
      <SegmentedControl
        aria-label="Text align"
        size="sm"
        bind:value={align}
        options={[
          { value: 'left', icon: Bold },
          { value: 'center', icon: Italic },
          { value: 'right', icon: Link2 },
        ]}
      />
      <span class="hint">{layout} · {align}</span>
    </div>
  </ComponentDoc>
</div>

<!-- =============================== OVERLAYS =============================== -->
<div class="group" id="overlays">
  <h2>Overlays</h2>

  <ComponentDoc
    title="Menu"
    note="Data-driven (open / onOpenChange / bind:open to control it; shortcut is a display hint only, wire the key with defineShortcut). ContextMenu opens the same items at the pointer. Pass items (with icon, shortcut, danger, separators, submenus). Rows are the shared 36px row primitive (28px when dense). Danger items are tinted, never solid. A label entry (type 'label') starts a labelled group (File, below)."
    imports="import {'{'} Menu, type MenuEntry {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <Menu label="Actions" items={fileMenu} onAction={(value) => toast(`Chose: ${value}`)} />
      <Menu
        icon={Plus}
        label="New"
        variant="primary"
        items={[
          { value: 'md', label: 'Markdown note' },
          { value: 'sheet', label: 'Sheet' },
          { value: 'drawing', label: 'Drawing' },
          { type: 'separator' },
          { value: 'upload', label: 'Upload files…', icon: Download },
        ]}
        onAction={(value) => toast(`New: ${value}`)}
      />
      <Menu
        icon={Settings}
        iconOnly
        variant="ghost"
        aria-label="More actions"
        items={fileMenu}
        align="end"
      />
    </div>
    <div class="row">
      <ContextMenu items={fileMenu} bind:open={ctxOpen} onAction={(value) => toast(`Chose: ${value}`)} class="ctx-area">
        Right-click, long-press, or focus and press Shift+F10
      </ContextMenu>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Popover"
    note="Anything interactive that doesn't deserve a dialog. Has a title (display font), optional description and a close button."
    imports="import {'{'} Popover {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <Popover
        triggerLabel="Share settings"
        title="Link sharing"
        description="Anyone with the link can comment. Expires in 7 days."
      >
        <Switch checked={true}>Allow comments</Switch>
        <Button size="sm" variant="primary" icon={Link2}>Copy link</Button>
      </Popover>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Tooltip"
    note="Names or describes an icon-only trigger. Short text, optional key hint. Not for anything interactive: use a Popover. To give an existing button a tooltip, pass a child snippet and spread its props on the button (the Download button here); without it Tooltip renders its own trigger."
    imports="import {'{'} Tooltip {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <Tooltip
        text="Copy link"
        shortcut="mod+shift+c"
        variant="secondary"
        iconOnly
        aria-label="Copy link"
      >
        <Icon icon={Link2} />
      </Tooltip>
      <Tooltip text="New file" variant="primary" iconOnly aria-label="New file">
        <Icon icon={Plus} />
      </Tooltip>
      <Tooltip text="Keyboard focus works too" variant="ghost">Hover or focus me</Tooltip>
      <Tooltip text="Download" shortcut="mod+shift+d">
        {#snippet child(props)}
          <IconButton {...props} variant="secondary" icon={Download} label="Download" />
        {/snippet}
      </Tooltip>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Dialog"
    note="Two sizes: sm = --width-form (default; md is an alias) and lg = --width-reading. Header, body and footer; Escape and the close button dismiss. Set initialFocus (selector or element) so a form dialog focuses its first field, not the close button. Right-aligned footer with the primary action last. Radius is --radius-lg."
    imports="import {'{'} Dialog {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <Dialog
        bind:open={newFolderOpen}
        title="New folder"
        description="Folders can nest and hold any kind of file."
        triggerLabel="New folder"
        initialFocus="[data-slot='dialog-body'] input"
      >
        <TextField label="Name" placeholder="e.g. projects" bind:value={dialogName} />
        {#snippet footer()}
          <Button onclick={() => (newFolderOpen = false)}>Cancel</Button>
          <Button
            variant="primary"
            onclick={() => {
              newFolderOpen = false;
              toast.success('Folder created', { description: dialogName || 'untitled' });
            }}>Create</Button
          >
        {/snippet}
      </Dialog>
      <Dialog title="Reading width" description="size=&quot;lg&quot; uses --width-reading." size="lg" triggerLabel="Large dialog" triggerVariant="secondary">
        <p class="hint">For dialogs with lists or two columns, like sharing and moving files.</p>
      </Dialog>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="ConfirmDialog"
    note="For questions that need an explicit answer. The danger tone uses the solid danger button, the one place it appears. onconfirm may return a Promise."
    imports="import {'{'} ConfirmDialog {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <ConfirmDialog
        triggerLabel="Publish…"
        triggerVariant="secondary"
        title="Publish this page?"
        description="It becomes visible to everyone with the link."
        confirmLabel="Publish"
        onconfirm={() => wait(800)}
      />
      <ConfirmDialog
        triggerLabel="Delete folder"
        title="Delete “acme”?"
        description="This moves 12 files to the trash. You can restore them for 30 days."
        confirmLabel="Delete folder"
        tone="danger"
        onconfirm={() => wait(800)}
      />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Drawer"
    note="A sheet from the edge for a task that needs room: details, settings. Same header, body, footer as Dialog. size: panel (--width-panel, default) or reading (--width-reading, history and diffs)."
    imports="import {'{'} Drawer {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <Drawer title="File details" description="q3-review.md" triggerLabel="Open details">
        <dl class="meta">
          <dt>Kind</dt>
          <dd>Markdown</dd>
          <dt>Size</dt>
          <dd class="mono">12.4 KB</dd>
          <dt>Version</dt>
          <dd class="mono">v4</dd>
          <dt>Path</dt>
          <dd class="mono">/projects/acme/q3-review.md</dd>
        </dl>
      </Drawer>
      <Drawer size="reading" title="Wide drawer" description="size=&quot;reading&quot;" triggerLabel="Open wide drawer">
        <p class="hint">Room for a revision list and a diff side by side.</p>
      </Drawer>
    </div>
  </ComponentDoc>
</div>

<!-- =============================== NAVIGATION =============================== -->
<div class="group" id="navigation">
  <h2>Navigation</h2>

  <ComponentDoc
    title="Tabs"
    note="Underline for page-level tabs, pill inside panels. The selected pill is accent-subtle with accent text. Counts are mono."
    imports="import {'{'} Tabs {'}'} from '#lib/components/index.ts'"
  >
    <Tabs aria-label="File views" items={pageTabs} bind:value={tabValue}>
      {#snippet panel(value)}
        <p class="hint">Panel: <b>{value}</b>. Rendered content appears here.</p>
      {/snippet}
    </Tabs>
    <Card padding="card">
      <Tabs aria-label="Filter files" variant="pill" items={panelTabs}>
        {#snippet panel(value)}
          <p class="hint">Showing <b>{value}</b> files.</p>
        {/snippet}
      </Tabs>
    </Card>
  </ComponentDoc>

  <ComponentDoc
    title="SectionNav"
    note="Vertical list of links for a section of the app: settings and this site's sidebar. A nav landmark around List and ListItem; current is the active href. With responsive it becomes a scrolling row on narrow screens."
    imports="import {'{'} SectionNav {'}'} from '#lib/components/index.ts'"
  >
    <div class="narrow">
      <SectionNav
        aria-label="Example sections"
        current={docPath}
        items={[
          { href: '/design/components', label: 'Components', icon: Grid2x2 },
          { href: '/design/spacing', label: 'Spacing', icon: List_ },
          { href: '/design/color', label: 'Color', icon: Star },
        ]}
      />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Breadcrumbs"
    note="Current page is plain text. More than 4 items collapse the middle into a menu."
    imports="import {'{'} Breadcrumbs {'}'} from '#lib/components/index.ts'"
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
    note="An inline message that stays until it's resolved. Tinted fill, Lucide status icon, no border. Use Toast for something that passes."
    imports="import {'{'} Banner {'}'} from '#lib/components/index.ts'"
  >
    <div class="stack">
      <Banner tone="info" title="New version available">Reload to get the latest changes.</Banner>
      <Banner tone="success" title="Backup finished"
        >Everything is saved to the trash for 30 days.</Banner
      >
      <Banner tone="warning" title="Storage almost full"
        >You've used 92% of your space.
        {#snippet action()}<Button size="sm">Manage</Button>{/snippet}
      </Banner>
      {#if banner}
        <Banner tone="danger" title="Sync failed" onclose={() => (banner = false)}>
          Pull the latest version and try again.
        </Banner>
      {:else}
        <Button size="sm" onclick={() => (banner = true)}>Bring the dismissed banner back</Button>
      {/if}
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Toast"
    note="Fire from anywhere with toast() from @ui-sdk/svelte/toast. The region is mounted once, in the root layout, via Toaster. Pass an action (label plus onAction, or an href) for an Undo-style button."
    imports="import {'{'} toast {'}'} from '@ui-sdk/svelte/toast'"
  >
    <div class="row">
      <Button onclick={() => toast('Saved', { description: 'q3-review.md · v4' })}>Default</Button>
      <Button
        onclick={() => toast('Moved to trash', { action: { label: 'Undo', onAction: () => toast.success('Restored') } })}
        >With action</Button
      >
      <Button icon={Check} onclick={() => toast.success('Link copied')}>Success</Button>
      <Button onclick={() => toast.info('3 new comments')}>Info</Button>
      <Button
        onclick={() => toast.warning('File is large', { description: 'Previews may be slow.' })}
        >Warning</Button
      >
      <Button
        onclick={() =>
          toast.error('Version conflict', { description: 'Pull the latest and try again.' })}
        >Error</Button
      >
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Spinner, Skeleton, Progress"
    note="Spinner for unknown short waits, Skeleton for content that is on its way, Progress when you know how far along it is."
    imports="import {'{'} Spinner, Skeleton, Progress {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <span class="label">spinner</span>
      <Spinner size="sm" />
      <Spinner size="md" label="Loading" />
    </div>
    <div class="row skeletons">
      <span class="label">skeleton</span>
      <Skeleton shape="circle" />
      <div class="stack grow">
        <Skeleton shape="text" width="60%" />
        <Skeleton shape="text" />
        <Skeleton shape="text" width="80%" />
      </div>
    </div>
    <div class="grid">
      <Progress label="Exporting" value={60} showValue />
      <Progress label="Uploaded" value={100} showValue />
      <Progress label="Indexing" value={null} />
      <Progress aria-label="Small" size="sm" value={30} />
    </div>
  </ComponentDoc>
</div>

<!-- =============================== DATA DISPLAY =============================== -->
<div class="group" id="data-display">
  <h2>Data display</h2>

  <ComponentDoc
    title="Badge"
    note="A short status or count. Tinted by tone, dot variant for lists, round tabular counts. Tones carry meaning, so don't use them for decoration."
    imports="import {'{'} Badge {'}'} from '#lib/components/index.ts'"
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
      <span class="label">count</span>
      <Badge count>3</Badge>
      <Badge count tone="accent">12</Badge>
      <Badge count tone="danger">128</Badge>
      <Badge tone="success" icon={Check}>Published</Badge>
    </div>
    <div class="row">
      <span class="label">agent</span>
      <Badge agent>deploy-bot</Badge>
      <Badge agent>claude</Badge>
      <span class="hint">Quiet Bot icon + name for agent authors (comments, "updated by", revisions).</span>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Tag, Kbd"
    note="Tag for user-chosen labels; add onremove to make it removable. Kbd shows a key; pass keys=&quot;mod+k&quot; and it renders the platform display (⌘K or Ctrl+K), or children for literal text. Same paper edge as a button."
    imports="import {'{'} Tag, Kbd {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      {#each tags as tag (tag)}
        <Tag onremove={() => (tags = tags.filter((t) => t !== tag))} removeLabel="Remove {tag}"
          >{tag}</Tag
        >
      {/each}
      <Tag>read-only</Tag>
      {#if tags.length < 3}<Button size="sm" onclick={() => (tags = ['design', 'q3', 'review'])}
          >Reset</Button
        >{/if}
    </div>
    <div class="row">
      <Kbd keys="mod+k" />
      <Kbd keys="mod+shift+p" />
      <Kbd keys="g t" />
      <Kbd keys="escape" />
      <Kbd>Any text</Kbd>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="CopyField"
    note="A command or value with a copy button that says Copied inline for a moment (no toast on success). Long values scroll sideways. tone=&quot;warning&quot; frames a one-time secret."
    imports="import {'{'} CopyField {'}'} from '#lib/components/index.ts'"
  >
    <div class="stack">
      <CopyField text="curl -fsSL https://folio.example.dev/install.sh | sh" aria-label="Install command" />
      <CopyField text="folio_9f2c1a7e4b0d" tone="warning" aria-label="API token" />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Brand and file icons"
    note="LogoMark, Wordmark, FileIcon and FolderIcon are exported from the index like every primitive. ColorSchemeSwitch is a segmented control; compact is one icon button that cycles System, Light, Dark."
    imports="import {'{'} LogoMark, Wordmark, FileIcon, FolderIcon, ColorSchemeSwitch {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      <LogoMark size={28} /><Wordmark />
      <FileIcon kind="markdown" size={32} /><FileIcon kind="sheet" size={32} /><FolderIcon color="pink" size={32} />
    </div>
    <div class="row">
      <ColorSchemeSwitch />
      <ColorSchemeSwitch compact />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Avatar, AvatarGroup"
    note="Initials fall back when there is no image. The color is picked deterministically from the folder palette, so a person always has the same one."
    imports="import {'{'} Avatar, AvatarGroup {'}'} from '#lib/components/index.ts'"
  >
    <div class="row">
      {#each team.slice(0, 5) as p (p.name)}<Avatar name={p.name} />{/each}
      <Avatar name="Ada Lovelace" size="sm" />
      <Avatar name="Ada Lovelace" size="lg" />
    </div>
    <div class="row">
      <AvatarGroup people={team} max={4} />
      <AvatarGroup people={team.slice(0, 3)} size="sm" />
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="List, ListItem"
    note="The row primitive: 36px, --space-2 padding, --radius-sm, hover fill. Selected is accent-subtle with accent text. Leading slot, label, mono meta. Menus, trees and this docs sidebar share it."
    imports="import {'{'} List, ListItem {'}'} from '#lib/components/index.ts'"
  >
    <div class="narrow">
      <Card padding="none">
        <div class="list-pad">
          <List>
            {#each files as file (file.path)}
              <ListItem
                selected={selectedFile === file.path}
                onclick={() => (selectedFile = file.path)}
                meta={file.size}
              >
                {#snippet leading()}<FileIcon
                    kind={file.kind}
                    name={file.name}
                    size={20}
                  />{/snippet}
                {file.name}
              </ListItem>
            {/each}
            <ListItem disabled meta="—">
              {#snippet leading()}<Icon icon={Settings} />{/snippet}
              Disabled row
            </ListItem>
          </List>
        </div>
      </Card>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="FolderTree"
    note="Tree with the same row. Chevrons are Lucide; file and folder icons are ours. Arrow keys, Home/End, typeahead, → / ← to expand and collapse."
    imports="import {'{'} FolderTree {'}'} from '#lib/components/index.ts'"
  >
    <div class="narrow">
      <Card padding="none">
        <div class="list-pad">
          <FolderTree nodes={sampleTree} label="Files" defaultExpanded={['/projects']} />
        </div>
      </Card>
    </div>
  </ComponentDoc>
</div>

<!-- =============================== LAYOUT =============================== -->
<div class="group" id="data-tables">
  <h2>Tables</h2>

  <ComponentDoc
    title="Table, SortHeader"
    note="For trash, shared links, tokens, users, responses. Default rows are control-md (36), dense = control-sm (28). Sticky header (give maxHeight or a sized parent), row hover, data-selected = accent-subtle. Cell attributes: data-numeric (right, tabular), data-mono, data-muted, data-align, data-shrink; plain drops the card chrome for lists with their own rows (the file table); rows: data-selected, data-interactive. SortHeader renders the sort button; sorting is yours."
    imports="import {'{'} Table, SortHeader {'}'} from '#lib/components/index.ts'"
  >
    <div class="stack">
      <Table caption="Credentials" maxHeight="14rem">
        <thead>
          <tr>
            <SortHeader label="Name" sort={sortKey === 'name' ? sortDir : null} onsort={() => sortBy('name')} />
            <th scope="col">Owner</th>
            <SortHeader label="Size (KB)" align="end" sort={sortKey === 'size' ? sortDir : null} onsort={() => sortBy('size')} />
            <th scope="col" data-mono>Id</th>
          </tr>
        </thead>
        <tbody>
          {#each sortedRows as r (r.id)}
            <tr data-interactive data-selected={pickedRow === r.id ? '' : undefined} onclick={() => (pickedRow = r.id)}>
              <td>{r.name}</td>
              <td>{#if r.owner.startsWith('agent')}<Badge agent>{r.owner}</Badge>{:else}{r.owner}{/if}</td>
              <td data-numeric>{r.size}</td>
              <td data-mono>{r.id}</td>
            </tr>
          {/each}
        </tbody>
      </Table>
      <Table dense caption="Dense credentials">
        <thead><tr><th scope="col">Name</th><th scope="col" data-numeric>Size (KB)</th></tr></thead>
        <tbody>
          {#each rows as r (r.id)}<tr><td>{r.name}</td><td data-numeric>{r.size}</td></tr>{/each}
        </tbody>
      </Table>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="SectionLabel"
    note="Label above a group of rows (Pinned, Folders). Decision: no --type-overline token; it is caption type in fg-subtle, sentence case. Hierarchy comes from color, spacing and --weight-strong."
    imports="import {'{'} SectionLabel {'}'} from '#lib/components/index.ts'"
  >
    <div class="stack narrow">
      <SectionLabel>Pinned</SectionLabel>
      <SectionLabel as="h3">Folders</SectionLabel>
    </div>
  </ComponentDoc>
</div>

<div class="group" id="layout">
  <h2>Layout</h2>

  <ComponentDoc
    title="Card"
    note="Paper with a 1px border and a 2px edge. padding: card (--space-4, default), panel (--space-6) or none. Interactive cards lift 1px on hover (shadow-sm to shadow-md) and settle on press. With href it renders a link."
    imports="import {'{'} Card {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid">
      <Card>
        <div class="card-body">
          <strong>Static card</strong>
          <span class="hint">Doesn't react to the pointer.</span>
        </div>
      </Card>
      <Card interactive onclick={() => toast('Opened')}>
        <div class="card-body">
          <FolderIcon color="pink" size={32} />
          <strong>Interactive</strong>
          <span class="hint">Hover me, press me.</span>
        </div>
      </Card>
      <Card href="/design">
        <div class="card-body">
          <FileIcon kind="markdown" size={32} />
          <strong>As a link</strong>
          <span class="hint mono">12 KB · v4</span>
        </div>
      </Card>
      <Card padding="panel">
        <div class="card-body">
          <strong>padding="panel"</strong>
          <span class="hint">--space-6, for auth and guest panels.</span>
        </div>
      </Card>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Disclosure"
    note="A titled section the user can open and close (ui-sdk Collapsible). For secondary detail most people skip, like the share dialog's For agents."
    imports="import {'{'} Disclosure {'}'} from '#lib/components/index.ts'"
  >
    <div class="narrow">
      <Disclosure title="For agents">
        <p class="hint">The same link from the CLI.</p>
        <CopyField text="folio share /inbox/report.md --reuse" aria-label="Share command" />
      </Disclosure>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="Separator"
    note="A 1px hairline for the few places that need one. Prefer spacing."
    imports="import {'{'} Separator {'}'} from '#lib/components/index.ts'"
  >
    <div class="stack">
      <Separator />
      <div class="row">
        Left <Separator orientation="vertical" /> Middle <Separator orientation="vertical" /> Right
      </div>
    </div>
  </ComponentDoc>

  <ComponentDoc
    title="EmptyState"
    note="Display-font title, one sentence, one or two actions. Takes a Lucide icon in a paper tile, or any illustration, like our folder icon."
    imports="import {'{'} EmptyState {'}'} from '#lib/components/index.ts'"
  >
    <div class="grid two">
      <EmptyState
        icon={Search}
        title="Nothing found"
        description="No files match “quarterly”. Try a shorter word, or search all folders."
      >
        {#snippet actions()}<Button>Clear search</Button>{/snippet}
      </EmptyState>
      <EmptyState
        title="This folder is empty"
        description="Drop files here or create something new."
      >
        {#snippet illustration()}<FolderIcon color="blue" size={48} filled={false} />{/snippet}
        {#snippet actions()}
          <Button variant="primary" icon={Plus}>New file</Button>
          <Button icon={Download}>Upload</Button>
        {/snippet}
      </EmptyState>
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
  .matrix {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .grow {
    flex: 1;
    min-width: var(--width-tile);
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
  :global(.ctx-area) {
    display: block;
    padding: var(--space-6);
    font: var(--type-ui);
    color: var(--color-fg-muted);
    border: 1px dashed var(--color-border-strong); /* dashed drop-zone look */
    border-radius: var(--radius-md);
  }
  .hint {
    font: var(--type-ui);
    color: var(--color-fg-muted);
  }
  .mono {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }
  .card-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  .list-pad {
    padding: var(--space-2);
  }
  .skeletons {
    align-items: flex-start;
  }
  .meta {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--space-2) var(--space-6);
    font: var(--type-ui);
  }
  .meta dt {
    color: var(--color-fg-muted);
  }
  .meta dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
</style>
