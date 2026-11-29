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
        note: 'Home and the prompt (top left), places and account (top right), the dock (bottom left) with the Notes pod beside it when the folder has a README, and the + node for new things. Islands are tabs on the window edges.',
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
        note: 'The path to the folder on the left, its contents on the right, every file kind. The Links pod appears because the folder is shared.',
        src: ACME,
        parts: ['Graph', 'Pod', 'Tool'],
      },
      {
        title: 'Peek and README',
        note: 'A count bubble peeks into a folder without opening it (dashed nodes); R opens the README panel.',
        src: '/files',
        steps: [
          ['click', 'button@Peek into projects'],
          ['click', 'button@README'],
        ],
        parts: ['Graph', 'Pod shape="panel"', 'Markdown'],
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
        note: 'Once the view moves, the View pod (zoom and recentre) joins the dock.',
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
        note: 'Folders add colour swatches.',
        src: '/files',
        steps: [['contextmenu', node('projects')]],
        parts: ['ActionGrid (swatches)'],
        ...POP,
      },
      {
        title: 'Canvas menu',
        note: 'Right-click the background.',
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
    note: 'The pill names where you are; ⌘K opens the palette over everything.',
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
          ['click', menuItem('New folder')],
        ],
        parts: ['InlineName (ghost node)'],
        ...POP,
      },
    ],
  },
  {
    title: 'File windows',
    note: 'Files open in windows over the dimmed graph: a header with the mode tray and tools, window controls on the right, and the file dock.',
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
      { title: 'Recent', src: '/recent', parts: ['Sheet', 'ItemList'] },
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
