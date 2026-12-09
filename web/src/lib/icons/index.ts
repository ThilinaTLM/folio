/**
 * Folio's UI glyphs (Quiet Paper): one line set on a 24 × 24 grid, in the same voice as the file and folder
 * icons. Render them with `<Icon icon={Trash} />` (#lib/components).
 *
 * Drawing rules (see docs/architecture/design-system.md):
 * - One line weight, 1.5 (set by Icon), round caps and joins. No fills, no tints: the line is the icon.
 * - Keep a 3 px margin (live area 4–20), corners at radius 2 on boxes, as few strokes as the meaning needs.
 * - `class="s"` (solid) only for things too small to stroke: dots, eyes, the ends of an ellipsis.
 * Styles for the classes live in styles/components.css ([data-slot='icon']).
 */

export interface Glyph {
  /** Kebab-case id, for galleries and tests. */
  readonly name: string;
  /** Inner SVG markup (paths, circles, rects) on the 24 × 24 grid. Static strings only, never user input. */
  readonly body: string;
}

const g = (name: string, body: string): Glyph => Object.freeze({ name, body });

// Shared shapes ---------------------------------------------------------------------------------
/** The folded-corner sheet of FileIcon. */
const SHEET =
  '<path d="M7.5 3.5h6l5 5v10a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z"/><path d="M13.5 3.75V7a1.5 1.5 0 0 0 1.5 1.5h3.25"/>';
/** The folder of FolderIcon: a tabbed back and a straight pocket line. */
const FOLDER =
  '<path d="M3.5 7a2 2 0 0 1 2-2h3.4c.42 0 .82.17 1.1.48L11.5 7h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/><path d="M3.5 10h17"/>';
const CIRCLE = '<circle cx="12" cy="12" r="8.5"/>';
const TRAY = '<path d="M4.5 15v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15"/>';
const SHIELD =
  '<path d="M12 3.75 18.5 6.25v5c0 4.3-2.8 7.4-6.5 8.95-3.7-1.55-6.5-4.65-6.5-8.95v-5Z"/>';
const PIN = '<path d="M9 4.5h6M10 4.5l-.5 5.25L6.5 13h11l-3-3.25L14 4.5M12 13v6.5"/>';
const SLASH = '<path d="M4 4l16 16"/>';
const RAYS =
  '<path d="M12 3.5v1.75M12 18.75v1.75M3.5 12h1.75M18.75 12h1.75M6 6l1.25 1.25M16.75 16.75 18 18M6 18l1.25-1.25M16.75 7.25 18 6"/>';
const dot = (cx: number, cy: number, r = 1) => `<circle class="s" cx="${cx}" cy="${cy}" r="${r}"/>`;

// Basics -----------------------------------------------------------------------------------------
export const Plus = g('plus', '<path d="M12 5.5v13M5.5 12h13"/>');
export const Minus = g('minus', '<path d="M5.5 12h13"/>');
export const Close = g('close', '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>');
export const Check = g('check', '<path d="M5.5 12.5l4 4 9-9"/>');
export const More = g('more', dot(6, 12, 1.25) + dot(12, 12, 1.25) + dot(18, 12, 1.25));
export const MoreVertical = g(
  'more-vertical',
  dot(12, 6, 1.25) + dot(12, 12, 1.25) + dot(12, 18, 1.25),
);
export const Loader = g(
  'loader',
  '<circle cx="12" cy="12" r="8" opacity=".25"/><path d="M12 4a8 8 0 0 1 8 8"/>',
);

// Arrows and chevrons ---------------------------------------------------------------------------
export const ChevronDown = g('chevron-down', '<path d="M7 10l5 5 5-5"/>');
/** Move to a folder: the folder with an arrow going in. */
export const FolderMove = g('folder-move', FOLDER + '<path d="M9 14.75h6M13 12.75l2 2-2 2"/>');
/** A path, as its separators: copy path. */
export const Path = g('path', '<path d="M10.5 5.5 7 18.5M17 5.5l-3.5 13"/>');
export const ChevronLeft = g('chevron-left', '<path d="M14 7l-5 5 5 5"/>');
export const SnapLeft = g(
  'snap-left',
  '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M12 5v14M9.5 10 7.5 12l2 2"/>',
);
export const SnapRight = g(
  'snap-right',
  '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M12 5v14M14.5 10l2 2-2 2"/>',
);
export const ChevronRight = g('chevron-right', '<path d="M10 7l5 5-5 5"/>');
export const ChevronsUpDown = g(
  'chevrons-up-down',
  '<path d="M8.5 9.5 12 6l3.5 3.5M8.5 14.5 12 18l3.5-3.5"/>',
);
export const ArrowUp = g('arrow-up', '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>');
export const ArrowDown = g('arrow-down', '<path d="M12 5v14M6.5 13.5 12 19l5.5-5.5"/>');
export const ArrowRight = g('arrow-right', '<path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/>');
export const ArrowDownToLine = g(
  'arrow-down-to-line',
  '<path d="M12 4.5v10.5M7.5 10.5 12 15l4.5-4.5M5.5 19.5h13"/>',
);
export const ArrowRightToLine = g(
  'arrow-right-to-line',
  '<path d="M4.5 12H15M10.5 7.5 15 12l-4.5 4.5M19.5 5.5v13"/>',
);
export const ArrowLeftToLine = g(
  'arrow-left-to-line',
  '<path d="M19.5 12H9M13.5 7.5 9 12l4.5 4.5M4.5 5.5v13"/>',
);
export const ArrowUpToLine = g(
  'arrow-up-to-line',
  '<path d="M12 19.5V9M7.5 13.5 12 9l4.5 4.5M5.5 4.5h13"/>',
);
export const CornerUpRight = g(
  'corner-up-right',
  '<path d="M5.5 19v-5a5 5 0 0 1 5-5h8.5M15 5l4 4-4 4"/>',
);
export const Undo = g(
  'undo',
  '<path d="M8.5 5 4.5 9l4 4"/><path d="M4.5 9h10a4.75 4.75 0 0 1 0 9.5H11"/>',
);
export const Redo = g(
  'redo',
  '<path d="M15.5 5l4 4-4 4"/><path d="M19.5 9h-10a4.75 4.75 0 0 0 0 9.5H13"/>',
);
export const Move = g(
  'move',
  '<path d="M4.5 8.5H19M15.5 5 19 8.5 15.5 12M19.5 15.5H5M8.5 12 5 15.5 8.5 19"/>',
);
export const ExternalLink = g(
  'external-link',
  '<path d="M18.5 13.5V17a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2h3.5"/><path d="M14.5 4.5h5v5M19.5 4.5 12 12"/>',
);
export const Maximize = g(
  'maximize',
  '<path d="M14.5 4.5h5v5M9.5 19.5h-5v-5M19.5 4.5l-6 6M4.5 19.5l6-6"/>',
);
export const SignOut = g(
  'sign-out',
  '<path d="M10 19.5H7a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2h3"/><path d="M10.5 12h9M16 8.5l3.5 3.5-3.5 3.5"/>',
);

// Items: files, folders and what you do to them ------------------------------------------------------
export const FilePlus = g('file-plus', SHEET + '<path d="M12 11.75v5.5M9.25 14.5h5.5"/>');
export const FileText = g('file-text', SHEET + '<path d="M9 13h6M9 16.5h4"/>');
export const FileX = g('file-x', SHEET + '<path d="M10 12.5l4 4M14 12.5l-4 4"/>');
export const FileQuestion = g(
  'file-question',
  SHEET +
    '<path d="M10.25 12.75a1.75 1.75 0 1 1 2.5 1.6c-.45.2-.75.6-.75 1.1v.3"/>' +
    dot(12, 17.75, 0.9),
);
export const FolderPlus = g('folder-plus', FOLDER + '<path d="M12 12.5v4.5M9.75 14.75h4.5"/>');
export const Pencil = g(
  'pencil',
  '<path d="M4.5 19.5l1-4L15.6 5.4a1.8 1.8 0 0 1 2.55 0l.45.45a1.8 1.8 0 0 1 0 2.55L8.5 18.5Z"/><path d="M14 7l3 3"/>',
);
export const Copy = g(
  'copy',
  '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
);
export const Duplicate = g(
  'duplicate',
  '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2M14 11.5v5M11.5 14h5"/>',
);
export const Trash = g(
  'trash',
  '<path d="M4.5 7h15M9.5 7V5.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7M6.5 7l.8 11.6a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9L17.5 7M10.5 11v5M13.5 11v5"/>',
);
export const Restore = g(
  'restore',
  '<rect x="4" y="4.5" width="16" height="4" rx="1.5"/><path d="M5.5 8.5V18a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8.5M12 17v-5M9.75 14.25 12 12l2.25 2.25"/>',
);
export const Download = g('download', TRAY + '<path d="M12 4.5v10M8 10.5l4 4 4-4"/>');
export const Upload = g('upload', TRAY + '<path d="M12 14.5v-10M8 8.5l4-4 4 4"/>');
export const Save = g(
  'save',
  '<path d="M6.5 4.5h9l4 4v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2Z"/><path d="M8.5 4.75V8h6V4.75M8 19.25V14.5h8v4.75"/>',
);
export const Pin = g('pin', PIN);
export const PinOff = g('pin-off', PIN + SLASH);
export const Share = g(
  'share',
  '<circle cx="17" cy="6.5" r="2.5"/><circle cx="7" cy="12" r="2.5"/><circle cx="17" cy="17.5" r="2.5"/><path d="M9.2 10.8l5.6-3.1M9.2 13.2l5.6 3.1"/>',
);
export const Link = g(
  'link',
  '<path d="M10.5 13.5a3.75 3.75 0 0 0 5.3 0l2.65-2.65a3.75 3.75 0 0 0-5.3-5.3l-.9.9M13.5 10.5a3.75 3.75 0 0 0-5.3 0l-2.65 2.65a3.75 3.75 0 0 0 5.3 5.3l.9-.9"/>',
);
export const Palette = g(
  'palette',
  '<path d="M12 4a8 8 0 0 0 0 16c1.1 0 1.75-.7 1.75-1.6 0-.45-.2-.8-.45-1.1a1.6 1.6 0 0 1-.4-1.05c0-.9.75-1.5 1.65-1.5h1.95A3.5 3.5 0 0 0 20 11.25C20 7.3 16.4 4 12 4Z"/>' +
    dot(8, 11.5) +
    dot(9.75, 8) +
    dot(14, 7.75) +
    dot(16.5, 10.75),
);

// Places and the app ----------------------------------------------------------------------------
export const Home = g(
  'home',
  '<path d="M4.5 10.5 12 4.5l7.5 6V18a1.5 1.5 0 0 1-1.5 1.5h-3.5v-5h-5v5H6A1.5 1.5 0 0 1 4.5 18Z"/>',
);
export const Clock = g('clock', CIRCLE + '<path d="M12 7.5V12l3 2"/>');
export const Search = g(
  'search',
  '<circle cx="10.75" cy="10.75" r="6"/><path d="M15.25 15.25 19.5 19.5"/>',
);
export const BookOpen = g(
  'book-open',
  '<path d="M12 6.75c-1.6-1.4-4-2-7.5-2v13c3.5 0 5.9.6 7.5 2 1.6-1.4 4-2 7.5-2v-13c-3.5 0-5.9.6-7.5 2ZM12 6.75v13"/>',
);
export const Settings = g(
  'settings',
  '<path d="M9.97 5.93 10.57 3.88h2.86l.6 2.05.83.34 1.87-1.03 2.03 2.03-1.03 1.87.34.83 2.05.6v2.86l-2.05.6-.34.83 1.03 1.87-2.03 2.03-1.87-1.03-.83.34-.6 2.05h-2.86l-.6-2.05-.83-.34-1.87 1.03-2.03-2.03 1.03-1.87-.34-.83-2.05-.6v-2.86l2.05-.6.34-.83-1.03-1.87 2.03-2.03 1.87 1.03Z"/><circle cx="12" cy="12" r="2.75"/>',
);
export const Sliders = g(
  'sliders',
  '<path d="M4.5 7.5h8M17.5 7.5h2M4.5 16.5h2M11.5 16.5h8"/><circle cx="15" cy="7.5" r="2.25"/><circle cx="9" cy="16.5" r="2.25"/>',
);
export const Bell = g(
  'bell',
  '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5Z"/><path d="M10 20.5a2.1 2.1 0 0 0 4 0"/>',
);
export const Keyboard = g(
  'keyboard',
  '<rect x="3.5" y="6.5" width="17" height="11" rx="2"/>' +
    dot(7.5, 10, 0.85) +
    dot(10.5, 10, 0.85) +
    dot(13.5, 10, 0.85) +
    dot(16.5, 10, 0.85) +
    '<path d="M9 14h6"/>',
);
export const Agent = g(
  'agent',
  '<rect x="4.5" y="8.5" width="15" height="11" rx="3"/><path d="M12 8.5V6"/>' +
    dot(12, 5, 1.1) +
    dot(9.5, 14, 1.1) +
    dot(14.5, 14, 1.1),
);
export const User = g(
  'user',
  '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5a7 7 0 0 1 14 0"/>',
);
export const UserPlus = g(
  'user-plus',
  '<circle cx="10" cy="8.5" r="3.5"/><path d="M3.5 19.5a6.5 6.5 0 0 1 13 0M18.5 8v5M16 10.5h5"/>',
);
export const Mail = g(
  'mail',
  '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4.5 7.5 12 13l7.5-5.5"/>',
);
export const Key = g(
  'key',
  '<circle cx="8" cy="15.5" r="4"/><path d="M11 12.5 19 4.5M16 7.5l2.5 2.5M13.75 9.75l2 2"/>',
);
export const Lock = g(
  'lock',
  '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.25v2"/>',
);
export const Shield = g('shield', SHIELD);
export const ShieldCheck = g('shield-check', SHIELD + '<path d="M9.25 12l2 2 3.5-3.5"/>');
export const ShieldOff = g('shield-off', SHIELD + SLASH);
export const Star = g(
  'star',
  '<path d="M12 4.25 14.35 9.1 19.6 9.8 15.75 13.45 16.75 18.75 12 16.2 7.25 18.75 8.25 13.45 4.4 9.8 9.65 9.1Z"/>',
);
export const Recenter = g(
  'recenter',
  '<circle cx="12" cy="12" r="6"/>' +
    dot(12, 12, 1.75) +
    '<path d="M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5"/>',
);
export const Design = g(
  'design',
  '<path d="M4.5 16 16 4.5l3.5 3.5L8 19.5Z"/><path d="M8 12.5l1.5 1.5M10.75 9.75l1.5 1.5M13.5 7l1.5 1.5"/>',
);

// Status ------------------------------------------------------------------------------------------
export const Info = g('info', CIRCLE + '<path d="M12 11v5"/>' + dot(12, 8));
export const Alert = g('alert', CIRCLE + '<path d="M12 7.75v5"/>' + dot(12, 16));
export const Warning = g(
  'warning',
  '<path d="M10.3 5a2 2 0 0 1 3.4 0l6.5 11.5a2 2 0 0 1-1.7 3H5.5a2 2 0 0 1-1.7-3Z"/><path d="M12 10v3.75"/>' +
    dot(12, 16.5),
);
export const Success = g('success', CIRCLE + '<path d="M8.5 12.25l2.25 2.25 4.75-4.75"/>');
export const Dot = g('dot', CIRCLE + dot(12, 12, 3));
export const Eye = g(
  'eye',
  '<path d="M3 12s3.25-6 9-6 9 6 9 6-3.25 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.5"/>',
);

// Views, layout and devices ------------------------------------------------------------------------
export const Grid = g(
  'grid',
  '<rect x="4.5" y="4.5" width="6" height="6" rx="1.5"/><rect x="13.5" y="4.5" width="6" height="6" rx="1.5"/><rect x="4.5" y="13.5" width="6" height="6" rx="1.5"/><rect x="13.5" y="13.5" width="6" height="6" rx="1.5"/>',
);
export const List = g(
  'list',
  dot(5.5, 7) + dot(5.5, 12) + dot(5.5, 17) + '<path d="M9 7h10M9 12h10M9 17h10"/>',
);
/** Page width (a document's measure): arrows out to two edges. */
export const Width = g(
  'width',
  '<path d="M4.5 5.5v13M19.5 5.5v13M8 12h8M10.5 9.5 8 12l2.5 2.5M13.5 9.5 16 12l-2.5 2.5"/>',
);
export const Columns = g(
  'columns',
  '<rect x="4" y="4.5" width="16" height="15" rx="2"/><path d="M9.5 4.5v15M14.5 4.5v15"/>',
);
export const Rows = g(
  'rows',
  '<rect x="4" y="4.5" width="16" height="15" rx="2"/><path d="M4 9.5h16M4 14.5h16"/>',
);
export const LayoutRadial = g(
  'layout-radial',
  '<circle cx="12" cy="12" r="2.25"/>' +
    '<circle cx="19.25" cy="12" r="1.75"/><circle cx="15.62" cy="18.28" r="1.75"/><circle cx="8.38" cy="18.28" r="1.75"/><circle cx="4.75" cy="12" r="1.75"/><circle cx="8.37" cy="5.72" r="1.75"/><circle cx="15.62" cy="5.72" r="1.75"/>' +
    '<path d="M15 12L17.5 12 M13.5 14.6L14.75 16.76 M10.5 14.6L9.25 16.76 M9 12L6.5 12 M10.5 9.4L9.25 7.24 M13.5 9.4L14.75 7.24"/>',
);
export const LayoutTree = g(
  'layout-tree',
  '<rect x="3.5" y="10" width="6" height="4" rx="1.25"/><rect x="14.5" y="4" width="6" height="4" rx="1.25"/><rect x="14.5" y="10" width="6" height="4" rx="1.25"/><rect x="14.5" y="16" width="6" height="4" rx="1.25"/>' +
    '<path d="M9.5 12h5M12 6v12M12 6h2.5M12 18h2.5"/>',
);
export const PictureInPicture = g(
  'picture-in-picture',
  '<path d="M20 11V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4"/><rect x="13" y="13.5" width="7" height="5.5" rx="1.5"/>',
);
export const Monitor = g(
  'monitor',
  '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2"/><path d="M12 16v3.5M8.5 19.5h7"/>',
);
export const Tablet = g(
  'tablet',
  '<rect x="5.5" y="3.5" width="13" height="17" rx="2"/><path d="M11 17h2"/>',
);
export const Phone = g(
  'phone',
  '<rect x="7" y="3.5" width="10" height="17" rx="2"/><path d="M11 17.5h2"/>',
);
export const Sun = g('sun', '<circle cx="12" cy="12" r="3.5"/>' + RAYS);
export const Moon = g(
  'moon',
  '<path d="M19.5 14.25A7.75 7.75 0 1 1 9.75 4.5a6 6 0 0 0 9.75 9.75Z"/>',
);
export const SunMoon = g(
  'sun-moon',
  '<circle cx="12" cy="12" r="3.5"/><path class="s" d="M12 8.5a3.5 3.5 0 0 0 0 7Z"/>' + RAYS,
);

// Text ------------------------------------------------------------------------------------------------
export const Bold = g(
  'bold',
  '<path d="M7.5 5.5h5a3.25 3.25 0 0 1 0 6.5h-5Zm0 6.5h6a3.25 3.25 0 0 1 0 6.5h-6Z" stroke-width="2"/>',
);
export const Italic = g('italic', '<path d="M10.5 5.5h7M6.5 18.5h7M14 5.5l-4 13"/>');
export const Code = g('code', '<path d="M8.5 7.5 4 12l4.5 4.5M15.5 7.5 20 12l-4.5 4.5"/>');
export const Heading = g('heading', '<path d="M6.5 5.5v13M17.5 5.5v13M6.5 12h11"/>');
export const WrapText = g(
  'wrap-text',
  '<path d="M4.5 7h15M4.5 17h4.5M4.5 12h12.5a2.5 2.5 0 0 1 0 5H14"/><path d="m15.5 15 -2 2 2 2"/>',
);
export const Braces = g(
  'braces',
  '<path d="M9 4.5H8a2 2 0 0 0-2 2v2.25A2 2 0 0 1 4.5 12 2 2 0 0 1 6 15.25v2.25a2 2 0 0 0 2 2h1M15 4.5h1a2 2 0 0 1 2 2v2.25A2 2 0 0 0 19.5 12a2 2 0 0 0-1.5 3.25v2.25a2 2 0 0 1-2 2h-1"/>',
);
