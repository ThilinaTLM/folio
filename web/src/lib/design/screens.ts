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
        parts: ['Flyout', 'Badge', 'Confirm'],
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
        title: 'Markdown, editing',
        note: 'Source beside a live preview; the layout tray switches source, split and preview.',
        src: `${ACME}/q3-review.md?edit`,
        parts: ['Sheet', 'LayoutTray', 'CodeEditor'],
      },
      {
        title: 'Sheet',
        src: `${ACME}/revenue.csv?edit`,
        parts: ['Sheet', 'Tray (rows and columns)', 'HeaderTools'],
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
        parts: ['Sheet', 'GenericViewer'],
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
