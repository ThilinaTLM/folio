/**
 * The screens gallery (/design/screens): every screen and state of the app, as live scenes (lib/design/Scene.svelte).
 * Add a scene when the app gains a screen, an island, a menu or a popup. Steps: lib/design/showcase/scene.ts.
 */
import type { Step } from './showcase/scene.ts';

export interface ScreenScene {
  title: string;
  note?: string;
  src: string;
  steps?: Step[];
  width?: number;
  height?: number;
  parts?: string[];
  signedOut?: boolean;
}
export interface ScreenGroup {
  title: string;
  note?: string;
  cols?: 1 | 2;
  scenes: ScreenScene[];
}

const ACME = '/files/projects/acme';
const node = (name: string) => `[data-node] .main@${name}`;
const menuItem = (label: string) => `[data-slot=menu-item]@${label}`;
/** Small frames for popups: the part of the canvas around them. */
const POP = { width: 960, height: 600 };

export const screenGroups: ScreenGroup[] = [
  {
    title: 'Canvas',
    note: 'The folder graph fills the window; controls float in islands at the corners and exist only while they apply.',
    scenes: [
      {
        title: 'Home',
        note: 'Home, the logo and name (top left), the prompt (top centre), places and account (top right), the dock (bottom left, in subfolders) with the Notes pod beside it when the folder has a README, the View pod (bottom right), and the + node for new things. The folder sits in the middle, its contents ring it: icon tiles (folders square, files round) named underneath. Islands are tabs on the window edges.',
        src: '/files',
        parts: [
          'Stage',
          'Island',
          'Pod',
          'Places',
          'Prompt',
          'Tool',
          'Graph',
          'FolderIcon',
          'FileIcon',
          'Avatar',
        ],
      },
      {
        title: 'Inside a folder',
        note: 'The path to the folder on the left (the parent with its sibling folders stacked over and under it), its contents all around, every file kind. Curved links steer round the tiles. The Links pod appears because the folder is shared.',
        src: ACME,
        parts: ['Graph', 'Pod', 'Tool'],
      },
      {
        title: 'Quick Shares folder',
        note: 'The built-in Quick Shares folder sits pinned in My files with its own icon, holding a shared file. It can’t be renamed, moved, copied or trashed; colour, icon, description and pinning still work.',
        src: '/files/Quick%20Shares',
        parts: ['Graph', 'FolderIcon', 'FileIcon'],
      },
      {
        title: 'Peek and README',
        note: 'A count bubble peeks into a folder without opening it: its contents fan outward, away from the centre. R opens the README panel.',
        src: '/files',
        steps: [
          ['click', 'button@Peek into projects'],
          ['click', 'button@README'],
        ],
        parts: ['Graph', 'Pod shape="panel"', 'Markdown'],
      },
      {
        title: 'Tree layout',
        note: 'L (or the View pod) switches to the left-to-right tree: the same tiles, named beside them. The choice is remembered.',
        src: '/files',
        steps: [
          ['click', 'button@Tree layout'],
          ['click', 'button@Peek into projects'],
        ],
        parts: ['Graph', 'Pod', 'Tool'],
      },
      {
        title: 'Path to the centre',
        note: 'Hovering a node lights its way back to the folder in the middle and quiets the rest.',
        src: '/files',
        steps: [
          ['click', 'button@Peek into projects'],
          ['hover', node('acme')],
        ],
        parts: ['Graph'],
      },
      {
        title: 'Drag to move',
        note: 'Drag a node (or the selection) onto any folder on the graph: the path, a sibling, a peek. The target lights up with its path; holding over a closed folder peeks into it; Esc cancels. Moves can be undone from the toast or with ⌘Z.',
        src: '/files',
        steps: [['drag', node('personal'), node('research')]],
        parts: ['Graph'],
      },
      {
        title: 'Selection',
        note: 'Shift-click selects; the dock turns into the accent selection pod.',
        src: ACME,
        steps: [
          ['shiftclick', node('q3-review.md')],
          ['shiftclick', node('revenue.csv')],
        ],
        parts: ['Pod tone="accent"', 'Tool'],
      },
      {
        title: 'Zoomed',
        note: 'Once the view moves, zoom and recentre join the layout switch in the View pod.',
        src: '/files',
        steps: [
          ['click', 'body'],
          ['key', '='],
        ],
        parts: ['Pod', 'Tool'],
      },
      {
        title: 'Narrow screen',
        note: 'Under 760 px the islands shrink and popups become bottom sheets.',
        src: ACME,
        width: 390,
        height: 760,
      },
    ],
  },
  {
    title: 'Menus',
    note: 'Item menus are action grids: tiles for safe actions, swatches for colours, rows last (danger never sits beside a safe tile).',
    cols: 2,
    scenes: [
      {
        title: 'New',
        note: 'A folder, a file of each type (Markdown, CSV, HTML, Excalidraw, draw.io) or an upload: icon buttons in a 4 × 2 grid, the highlighted one named in the header.',
        src: '/files',
        steps: [['click', '[data-slot=menu-trigger]@New']],
        parts: ['Tool menu', 'ActionGrid'],
        ...POP,
      },
      {
        title: 'File menu',
        src: ACME,
        steps: [['contextmenu', node('q3-review.md')]],
        parts: ['app/ContextMenu', 'ActionGrid'],
        ...POP,
      },
      {
        title: 'Folder menu',
        note: 'Right-click a folder node: its actions as icon buttons, then its colours.',
        src: '/files',
        steps: [['contextmenu', node('projects')]],
        parts: ['ActionGrid (swatches)'],
        ...POP,
      },
      {
        title: 'Built-in folder menu',
        note: 'The Quick Shares folder’s menu: no rename, move, copy or trash. Share, pin and colours stay.',
        src: '/files',
        steps: [['contextmenu', node('Quick Shares')]],
        parts: ['ActionGrid (swatches)'],
        ...POP,
      },
      {
        title: 'Canvas menu',
        note: 'Right-click the empty canvas: only New. The folder’s own actions are on its node.',
        src: ACME,
        steps: [['contextmenu', '.viewport']],
        parts: ['app/ContextMenu', 'MenuEntries'],
        ...POP,
      },
      {
        title: 'Account',
        src: '/files',
        steps: [['click', '[data-slot=menu-trigger]@Ada Lovelace']],
        parts: ['Tool menu', 'MenuEntries'],
        ...POP,
      },
      {
        title: 'Rename in place',
        src: ACME,
        steps: [
          ['contextmenu', node('revenue.csv')],
          ['click', menuItem('Rename')],
        ],
        parts: ['InlineName'],
        ...POP,
      },
    ],
  },
  {
    title: 'Prompt',
    note: 'The search field at the top centre; ⌘K opens the palette under it, over everything.',
    cols: 2,
    scenes: [
      {
        title: 'Palette',
        src: '/files',
        steps: [['click', 'button@Open the command palette (in My files)']],
        parts: ['Prompt', 'Kbd'],
        ...POP,
      },
      {
        title: 'Palette, searching',
        src: '/files',
        steps: [
          ['click', 'button@Open the command palette (in My files)'],
          ['type', '[data-slot=command-input]', 'acme'],
        ],
        parts: ['Prompt'],
        ...POP,
      },
    ],
  },
  {
    title: 'Flyouts',
    note: 'Anchored cards instead of centred dialogs. They grow from the control that opened them.',
    cols: 2,
    scenes: [
      {
        title: 'Share',
        src: ACME,
        steps: [
          ['contextmenu', node('q3-review.md')],
          ['click', menuItem('Share')],
        ],
        parts: ['Flyout', 'Chips', 'TextField', 'Button'],
        ...POP,
      },
      {
        title: 'Share, existing links',
        src: ACME,
        steps: [['click', 'button@Shared with a link']],
        note: 'Each link has Copy link; one made before addresses were kept says it can’t be shown and offers a replacement.',
        parts: ['Flyout', 'Row', 'Tool', 'Confirm'],
        ...POP,
      },
      {
        title: 'Move',
        src: ACME,
        steps: [
          ['contextmenu', node('q3-review.md')],
          ['click', menuItem('Move to')],
        ],
        parts: ['Flyout', 'SearchInput', 'FolderIcon'],
        ...POP,
      },
      {
        title: 'New folder',
        src: '/files',
        steps: [
          ['click', '[data-slot=menu-trigger]@New'],
          ['click', menuItem('Folder')],
        ],
        parts: ['InlineName (ghost node)'],
        ...POP,
      },
    ],
  },
  {
    title: 'File windows',
    note: 'Files open in windows over the dimmed graph: a header with the mode tabs after the name, the file’s tools and window controls on the right.',
    scenes: [
      {
        title: 'Markdown',
        src: `${ACME}/q3-review.md`,
        parts: ['Sheet', 'Tray', 'Tool', 'WindowGlyph', 'Prose'],
      },
      {
        title: 'Markdown, front matter',
        note: 'Leading YAML front matter is not part of the page: Read shows it as a small properties block of plain text.',
        src: `${ACME}/q3-review.md`,
        parts: ['Sheet', 'Prose', 'Markdown (properties)'],
      },
      {
        title: 'Markdown, Live',
        note: 'Live is the editor `e` opens: headings, emphasis, links, task boxes, Mermaid and math drawn in place, the syntax shown only on the line with the caret. The formatting tray (bold, italic, link, heading, list, code) sits after the mode tabs; a word count below.',
        src: `${ACME}/q3-review.md?edit`,
        parts: ['Sheet', 'Tray (modes, formatting)', 'MarkdownEditor', 'MarkdownLive'],
      },
      {
        title: 'Markdown, Live with the caret in a heading',
        note: 'The marks of the line being edited show; every other line stays rendered, and no line changes height.',
        src: `${ACME}/q3-review.md?edit`,
        steps: [['click', '.cm-line.lp-h1']],
        parts: ['MarkdownLive'],
      },
      {
        title: 'Markdown, Source',
        note: 'Plain Markdown with line numbers, saved exactly as typed; the same formatting tray.',
        src: `${ACME}/q3-review.md?edit`,
        steps: [['click', 'button@Source']],
        parts: ['Sheet', 'MarkdownLive'],
      },
      {
        title: 'Sheet',
        note: 'Row 1 stays frozen above the scrolling rows. History and Find sit before the rows-and-columns tray; the status line shows the selection’s A1 reference.',
        src: `${ACME}/revenue.csv?edit`,
        parts: ['Sheet', 'Tray (history, find, rows and columns)', 'HeaderTools', 'RevoGrid'],
      },
      {
        title: 'Sheet, header menu',
        note: 'Right-click a column or row header: an action grid with insert, sort (a view; the file keeps its order), auto-fit and delete.',
        src: `${ACME}/revenue.csv?edit`,
        steps: [['contextmenu', '.col-label@C']],
        parts: ['Sheet', 'app/ContextMenu', 'ActionGrid'],
        ...POP,
      },
      {
        title: 'Sheet, sorted view',
        note: 'Sorting is a view: the row numbers still count the file’s order, and the status line offers Apply sort (an edit you can undo) or Clear sort.',
        src: `${ACME}/revenue.csv?edit`,
        steps: [
          ['contextmenu', '.col-label@C'],
          ['click', menuItem('Sort Z → A')],
        ],
        parts: ['Sheet', 'RevoGrid', 'Button'],
      },
      {
        title: 'Sheet, find',
        note: 'Find (mod+F) steps through matches; Filter rows hides the others, still as a view.',
        src: `${ACME}/revenue.csv?edit`,
        steps: [
          ['click', 'button@Find'],
          ['type', '.find input', 'a'],
        ],
        parts: ['Sheet', 'SearchInput', 'IconButton', 'Button'],
      },
      {
        title: 'HTML',
        src: '/files/research/standup.html',
        parts: ['Sheet', 'Tray (preview width)'],
      },
      {
        title: 'Excalidraw',
        src: `${ACME}/architecture.excalidraw`,
        parts: ['Sheet', 'ExcalidrawEditor'],
      },
      {
        title: 'draw.io',
        src: `${ACME}/network.drawio`,
        parts: ['Sheet', 'DrawioEditor'],
      },
      {
        title: 'Image, PDF, video',
        src: '/files/media/photo.png',
        parts: ['Sheet', 'GenericViewer', 'ImageViewer'],
      },
      {
        title: 'Image at 100%',
        note: '1 shows the picture at its own size; drag to pan, wheel or pinch to zoom around the cursor, double-click toggles fit and 100%. 0 fits again. The zoom readout and background tool sit in the header.',
        src: '/files/media/photo.png',
        steps: [['key', '1']],
        parts: ['Sheet', 'ImageViewer', 'HeaderTools', 'Tool'],
      },
      {
        title: 'Image on checkerboard',
        note: 'The background tool cycles surface, checkerboard and dark, to see transparency.',
        src: '/files/media/photo.png',
        steps: [['click', 'button@Background: Surface']],
        parts: ['Sheet', 'ImageViewer', 'HeaderTools', 'Tool'],
      },
      {
        title: 'Code file',
        note: 'Read-only CodeMirror: line numbers, fold gutter, a grammar chosen from the file name. Find opens on mod+f or the header tool; wrap is a header toggle.',
        src: '/files/media/worker.ts',
        parts: ['Sheet', 'GenericViewer', 'TextViewer', 'CodeEditor', 'HeaderTools'],
      },
      {
        title: 'Code file, find',
        src: '/files/media/worker.ts',
        steps: [
          ['wait', 800],
          ['click', 'button@Find'],
        ],
        parts: ['TextViewer', 'CodeEditor'],
      },
      {
        title: 'JSON file',
        note: 'Shown as stored, folds by object. The Formatted header tool re-indents the view only; invalid JSON shows the parse error and marks the line.',
        src: '/files/media/package.json',
        parts: ['Sheet', 'GenericViewer', 'TextViewer', 'CodeEditor'],
      },
      {
        title: 'JSON, formatted',
        src: '/files/media/package.json',
        steps: [['click', 'button@Formatted']],
        parts: ['TextViewer', 'Tool (pressed)'],
      },
      {
        title: 'JSON, invalid',
        note: 'The parser message and the line it points at.',
        src: '/files/media/broken.json',
        parts: ['TextViewer', 'CodeEditor'],
      },
      {
        title: 'PDF',
        note: 'PDF.js pages on the subtle surface (white in dark mode too); page, zoom, fit and find are header tools.',
        src: '/files/media/doc.pdf',
        parts: ['Sheet', 'PdfViewer', 'HeaderTools'],
      },
      {
        title: 'PDF, damaged',
        note: 'A corrupt or encrypted PDF shows why it can’t be previewed, with Download.',
        src: '/files/media/broken.pdf',
        parts: ['Sheet', 'PdfViewer', 'EmptyState'],
      },
      {
        title: 'Maximised',
        note: 'F maximises; the header takes the top row and the prompt moves into it.',
        src: `${ACME}/q3-review.md`,
        steps: [['key', 'f']],
        parts: ['Sheet'],
      },
      {
        title: 'Minimised',
        note: 'M tucks a window into the tray beside the dock.',
        src: `${ACME}/q3-review.md`,
        steps: [['key', 'm']],
        parts: ['Windows (tray)', 'Pod'],
      },
    ],
  },
  {
    title: 'Pages',
    note: 'Everything that is not a file is a window too.',
    scenes: [
      { title: 'Recent', src: '/recent', parts: ['Sheet', 'Rows', 'Row'] },
      { title: 'Shared links', src: '/shared', parts: ['Sheet', 'Chips', 'Table', 'Badge'] },
      { title: 'Trash', src: '/trash', parts: ['Sheet', 'Table', 'Confirm'] },
      {
        title: 'Admin',
        src: '/admin',
        parts: ['Sheet', 'Table', 'Avatar', 'Badge', 'Menu', 'EmptyState'],
      },
      {
        title: 'Admin, inviting',
        src: '/admin',
        steps: [['click', 'button@Invite someone']],
        parts: ['Flyout', 'TextField', 'Chips', 'CopyField'],
      },
      {
        title: 'Settings: profile',
        src: '/settings/profile',
        parts: ['Sheet', 'SectionNav', 'Card', 'TextField', 'Avatar'],
      },
      { title: 'Settings: password', src: '/settings/password', parts: ['Card', 'TextField'] },
      {
        title: 'Settings: access tokens',
        note: 'Tokens for the folio command-line tool. The secret of a new token is shown once, in a CopyField.',
        src: '/settings/tokens',
        parts: ['Sheet', 'Rows', 'Row', 'EmptyState'],
      },
      {
        title: 'Settings: new access token',
        src: '/settings/tokens',
        steps: [['click', 'button@New token']],
        parts: ['Flyout', 'TextField', 'Chips', 'CopyField'],
      },
      {
        title: 'Settings: appearance',
        src: '/settings/appearance',
        parts: ['Card', 'SegmentedControl'],
      },
      { title: 'Keyboard shortcuts', src: '/shortcuts', parts: ['Sheet', 'Kbd'] },
      { title: 'Not found', src: '/files/nothing-here', parts: ['Sheet', 'EmptyState'] },
    ],
  },
  {
    title: 'Outside the canvas',
    note: 'Sign-in and invite pages, and what a visitor with a share link sees.',
    cols: 2,
    scenes: [
      {
        title: 'Sign in',
        src: '/login',
        signedOut: true,
        parts: ['AuthLayout', 'Card', 'TextField', 'Banner'],
      },
      {
        title: 'Accept an invite',
        src: '/invite/foli_showcase',
        signedOut: true,
        parts: ['AuthLayout', 'Avatar', 'TextField', 'PasswordStrength'],
      },
      {
        title: 'Shared folder',
        src: '/s/fols_showcase_folder',
        parts: ['PublicBar', 'PublicFolder', 'Breadcrumbs', 'SegmentedControl'],
      },
      {
        title: 'Shared folder, list',
        src: '/s/fols_showcase_folder',
        steps: [['click', '[data-slot=segmented-control-item]@list']],
        parts: ['PublicFolder'],
      },
      { title: 'Shared file', src: '/s/fols_showcase_file', parts: ['PublicBar', 'PublicFile'] },
      { title: 'Link not found', src: '/s/fols_missing', parts: ['ShareNotFound', 'EmptyState'] },
    ],
  },
];
