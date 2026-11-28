/**
 * Folio's UI glyphs: one hand-drawn set on a 24 × 24 grid, in the same voice as the file and folder icons
 * (soft corners, round caps, a tinted body). Render them with `<Icon icon={Trash} />` (#lib/components).
 *
 * Drawing rules (see docs/proposals/design-system.md#ui-icons):
 * - Strokes are 1.75 (set by Icon), round caps and joins, keep 2 px clear of the edge.
 * - `class="d"` (duotone): stroked and filled with a tint of currentColor. One body per glyph, the thing itself
 *   (the bin, the sheet, the head), never the decoration.
 * - `class="s"` (solid): filled, no stroke. Dots, eyes, the ends of an ellipsis.
 * - Everything else is a plain stroke. Lines inside a tinted body stay plain strokes.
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
/** The folded-corner sheet of FileIcon, redrawn as a line glyph. */
const SHEET =
  '<path class="d" d="M7 3h6.75L19 8.25V19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M13.5 3.25v3.5a1.75 1.75 0 0 0 1.75 1.75h3.5"/>';
/** The pocket folder of FolderIcon: back panel with a tab, front with a dipped lip. */
const FOLDER =
  '<path class="d" d="M3 6.5A2 2 0 0 1 5 4.5h3.4c.5 0 .96.2 1.3.56L11 6.5h8a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 10.5c3 0 5.6 1.5 9 1.5s6-1.5 9-1.5"/>';
const CIRCLE = '<circle class="d" cx="12" cy="12" r="8.75"/>';
const TRAY = '<path class="d" d="M4 14.5v3A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5v-3"/>';
const SHIELD = '<path class="d" d="M12 3.25 19 6v5.25c0 4.6-3 7.9-7 9.5-4-1.6-7-4.9-7-9.5V6Z"/>';
const PIN =
  '<path class="d" d="M9 3.5h6l-.75 5.25L17.5 12v1.75h-11V12l3.25-3.25Z"/><path d="M12 13.75v6.75"/>';
const SLASH = '<path d="M3.75 3.75l16.5 16.5"/>';
const dot = (cx: number, cy: number, r = 1.15) =>
  `<circle class="s" cx="${cx}" cy="${cy}" r="${r}"/>`;

// Basics -----------------------------------------------------------------------------------------
export const Plus = g('plus', '<path d="M12 5v14M5 12h14"/>');
export const Minus = g('minus', '<path d="M5 12h14"/>');
export const Close = g('close', '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>');
export const Check = g('check', '<path d="M5 12.5l4.5 4.5L19 7.5"/>');
export const More = g('more', dot(5.5, 12, 1.6) + dot(12, 12, 1.6) + dot(18.5, 12, 1.6));
export const MoreVertical = g(
  'more-vertical',
  dot(12, 5.5, 1.6) + dot(12, 12, 1.6) + dot(12, 18.5, 1.6),
);
export const Loader = g(
  'loader',
  '<circle cx="12" cy="12" r="8.5" opacity=".22"/><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5"/>',
);

// Arrows and chevrons ---------------------------------------------------------------------------
export const ChevronDown = g('chevron-down', '<path d="M6.5 9.5 12 15l5.5-5.5"/>');
export const ChevronRight = g('chevron-right', '<path d="M9.5 6.5 15 12l-5.5 5.5"/>');
export const ChevronsUpDown = g('chevrons-up-down', '<path d="M8 9.5l4-4 4 4M8 14.5l4 4 4-4"/>');
export const ArrowUp = g('arrow-up', '<path d="M12 19.5v-15M6.5 10 12 4.5l5.5 5.5"/>');
export const ArrowDown = g('arrow-down', '<path d="M12 4.5v15M6.5 14l5.5 5.5 5.5-5.5"/>');
export const ArrowRight = g('arrow-right', '<path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5"/>');
export const ArrowDownToLine = g(
  'arrow-down-to-line',
  '<path d="M12 3.5v11M7 9.5l5 5 5-5M5 20h14"/>',
);
export const ArrowRightToLine = g(
  'arrow-right-to-line',
  '<path d="M3.5 12h11M9.5 7l5 5-5 5M20 5v14"/>',
);
export const CornerUpRight = g(
  'corner-up-right',
  '<path d="M5 19.5V14a5 5 0 0 1 5-5h9.5M15 4.5 19.5 9 15 13.5"/>',
);
export const Undo = g(
  'undo',
  '<path d="M8.5 4.5 4 9l4.5 4.5"/><path d="M4 9h10.25a5.25 5.25 0 0 1 0 10.5H10.5"/>',
);
export const Move = g('move', '<path d="M4 8h15.5M15.5 4l4 4-4 4M20 16H4.5M8.5 12l-4 4 4 4"/>');
export const ExternalLink = g(
  'external-link',
  '<path class="d" d="M19 13.5v4A2.5 2.5 0 0 1 16.5 20h-10A2.5 2.5 0 0 1 4 17.5v-10A2.5 2.5 0 0 1 6.5 5h4"/><path d="M14.5 4H20v5.5M20 4l-8.5 8.5"/>',
);
export const Maximize = g(
  'maximize',
  '<path d="M14.5 4H20v5.5M9.5 20H4v-5.5M20 4l-6.5 6.5M4 20l6.5-6.5"/>',
);
export const SignOut = g(
  'sign-out',
  '<path class="d" d="M10.5 20.5h-4A2.5 2.5 0 0 1 4 18V6a2.5 2.5 0 0 1 2.5-2.5h4"/><path d="M10 12h10.5M16.5 8l4 4-4 4"/>',
);

// Items: files, folders and what you do to them ------------------------------------------------------
export const FilePlus = g('file-plus', SHEET + '<path d="M12 11.5v6M9 14.5h6"/>');
export const FileText = g('file-text', SHEET + '<path d="M8.75 12.75h6.5M8.75 16.25h4.5"/>');
export const FileX = g('file-x', SHEET + '<path d="M9.75 12.25l4.5 4.5M14.25 12.25l-4.5 4.5"/>');
export const FileQuestion = g(
  'file-question',
  SHEET + '<path d="M10 12.5a2 2 0 1 1 2.8 1.85c-.5.2-.8.6-.8 1.15v.25"/>' + dot(12, 18.1, 1),
);
export const FolderPlus = g('folder-plus', FOLDER + '<path d="M12 13v5M9.5 15.5h5"/>');
export const Pencil = g(
  'pencil',
  '<path class="d" d="M15.25 4.75a2.3 2.3 0 0 1 3.25 3.25L8.25 18.25 4 19.5l1.25-4.25Z"/><path d="M13.5 6.5l4 4"/>',
);
export const Copy = g(
  'copy',
  '<path d="M15.5 5.5V5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h.5"/><rect class="d" x="8.5" y="8.5" width="12" height="12" rx="2.25"/>',
);
export const Duplicate = g(
  'duplicate',
  '<path d="M15.5 5.5V5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h.5"/><rect class="d" x="8.5" y="8.5" width="12" height="12" rx="2.25"/><path d="M14.5 11.75v5.5M11.75 14.5h5.5"/>',
);
export const Trash = g(
  'trash',
  '<path class="d" d="M6 7.5h12l-.8 11.15a2 2 0 0 1-2 1.85H8.8a2 2 0 0 1-2-1.85Z"/><path d="M4 7.5h16M9.5 7.5V5.25c0-.7.55-1.25 1.25-1.25h2.5c.7 0 1.25.55 1.25 1.25V7.5M10.25 11v5.5M13.75 11v5.5"/>',
);
export const Restore = g(
  'restore',
  '<rect class="d" x="3" y="3.75" width="18" height="5" rx="1.5"/><path d="M5 8.75V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.75M12 17.5v-5.5M9.5 14.5 12 12l2.5 2.5"/>',
);
export const Download = g('download', TRAY + '<path d="M12 3.5v11M7.5 10 12 14.5l4.5-4.5"/>');
export const Upload = g('upload', TRAY + '<path d="M12 14.5v-11M7.5 8 12 3.5 16.5 8"/>');
export const Save = g(
  'save',
  '<path class="d" d="M5.5 3.5h9.75l5.25 5.25V18.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z"/><path d="M7.5 3.75V7.5h6.5V3.75M7.5 20.25V15h9v5.25"/>',
);
export const Pin = g('pin', PIN);
export const PinOff = g('pin-off', PIN + SLASH);
export const Share = g(
  'share',
  '<circle class="d" cx="17.5" cy="5.75" r="2.75"/><circle class="d" cx="6.5" cy="12" r="2.75"/><circle class="d" cx="17.5" cy="18.25" r="2.75"/><path d="M8.9 10.65l6.2-3.55M8.9 13.35l6.2 3.55"/>',
);
export const Link = g(
  'link',
  '<path d="M10 14a4.25 4.25 0 0 0 6 0l3-3a4.25 4.25 0 0 0-6-6l-1.25 1.25M14 10a4.25 4.25 0 0 0-6 0l-3 3a4.25 4.25 0 0 0 6 6l1.25-1.25"/>',
);
export const Palette = g(
  'palette',
  '<path class="d" d="M12 3.25a8.75 8.75 0 0 0 0 17.5c1.2 0 2-.8 2-1.85 0-.5-.2-.9-.5-1.25a1.8 1.8 0 0 1-.5-1.2c0-1 .85-1.7 1.85-1.7h2.15a3.75 3.75 0 0 0 3.75-3.75c0-4.25-3.9-7.75-8.75-7.75Z"/>' +
    dot(7.75, 11.5) +
    dot(9.75, 7.75) +
    dot(14.25, 7.5) +
    dot(17, 10.5),
);

// Places and the app ----------------------------------------------------------------------------
export const Home = g(
  'home',
  '<path class="d" d="M4 10.25 12 3.75l8 6.5V18a2 2 0 0 1-2 2h-3.5v-5.25h-5V20H6a2 2 0 0 1-2-2Z"/>',
);
export const Clock = g('clock', CIRCLE + '<path d="M12 7.25V12l3.25 2"/>');
export const Search = g(
  'search',
  '<circle class="d" cx="10.5" cy="10.5" r="6.25"/><path d="M15.25 15.25 20 20"/>',
);
export const BookOpen = g(
  'book-open',
  '<path class="d" d="M12 6.5C10.4 5 8 4.5 3.75 4.5v13.25c4.25 0 6.65.5 8.25 2 1.6-1.5 4-2 8.25-2V4.5C16 4.5 13.6 5 12 6.5Z"/><path d="M12 6.5v13.25"/>',
);
export const Settings = g(
  'settings',
  '<path class="d" d="M19.17 12.67 21.17 14.08 19.95 17.01 17.54 16.6 16.6 17.54 17.01 19.95 14.08 21.17 12.67 19.17 11.33 19.17 9.92 21.17 6.99 19.95 7.4 17.54 6.46 16.6 4.05 17.01 2.83 14.08 4.83 12.67 4.83 11.33 2.83 9.92 4.05 6.99 6.46 7.4 7.4 6.46 6.99 4.05 9.92 2.83 11.33 4.83 12.67 4.83 14.08 2.83 17.01 4.05 16.6 6.46 17.54 7.4 19.95 6.99 21.17 9.92 19.17 11.33Z"/><circle cx="12" cy="12" r="2.75"/>',
);
export const Sliders = g(
  'sliders',
  '<path d="M4 7h8.5M17.5 7H20M4 17h2.5M11.5 17H20"/><circle class="d" cx="15" cy="7" r="2.25"/><circle class="d" cx="9" cy="17" r="2.25"/>',
);
export const Bell = g(
  'bell',
  '<path class="d" d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2.25h-15Z"/><path d="M10 20.75a2.1 2.1 0 0 0 4 0"/>',
);
export const Keyboard = g(
  'keyboard',
  '<rect class="d" x="2.75" y="6" width="18.5" height="12" rx="2.5"/>' +
    dot(7, 10, 0.95) +
    dot(10.33, 10, 0.95) +
    dot(13.67, 10, 0.95) +
    dot(17, 10, 0.95) +
    '<path d="M8.5 14.25h7"/>',
);
export const Agent = g(
  'agent',
  '<rect class="d" x="4.5" y="8" width="15" height="11.5" rx="3.25"/><path d="M12 8V5.25"/>' +
    dot(12, 4.25, 1.25) +
    dot(9.5, 13.75, 1.25) +
    dot(14.5, 13.75, 1.25),
);
export const User = g(
  'user',
  '<circle class="d" cx="12" cy="8.25" r="3.75"/><path class="d" d="M4.75 20a7.25 7.25 0 0 1 14.5 0Z"/>',
);
export const UserPlus = g(
  'user-plus',
  '<circle class="d" cx="10" cy="8.25" r="3.75"/><path class="d" d="M3 20a7 7 0 0 1 14 0Z"/><path d="M19 7.5v6M16 10.5h6"/>',
);
export const Mail = g(
  'mail',
  '<rect class="d" x="3" y="5.25" width="18" height="13.5" rx="2.5"/><path d="M4 7.25l8 6 8-6"/>',
);
export const Key = g(
  'key',
  '<circle class="d" cx="8" cy="15.5" r="4.25"/><path d="M11 12.5 19.5 4M16.5 7l2.5 2.5M14.25 9.25l2 2"/>',
);
export const Lock = g(
  'lock',
  '<rect class="d" x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5V16.5"/>',
);
export const Shield = g('shield', SHIELD);
export const ShieldCheck = g('shield-check', SHIELD + '<path d="M9 12l2.25 2.25L15.25 10"/>');
export const ShieldOff = g('shield-off', SHIELD + SLASH);
export const Star = g(
  'star',
  '<path class="d" d="M12 3.6 14.59 9.04 20.56 9.82 16.18 13.96 17.29 19.88 12 17 6.71 19.88 7.82 13.96 3.44 9.82 9.41 9.04Z"/>',
);
export const Recenter = g(
  'recenter',
  '<circle cx="12" cy="12" r="6.5"/>' +
    dot(12, 12, 2.25) +
    '<path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
);
export const Design = g(
  'design',
  '<path class="d" d="M3.5 16.75 16.75 3.5l3.75 3.75L7.25 20.5Z"/><path d="M7.25 13l1.75 1.75M10.25 10l1.75 1.75M13.25 7l1.75 1.75"/>',
);

// Status ------------------------------------------------------------------------------------------
export const Info = g('info', CIRCLE + '<path d="M12 11v5.25"/>' + dot(12, 7.9));
export const Alert = g('alert', CIRCLE + '<path d="M12 7.5v5.25"/>' + dot(12, 16.1));
export const Warning = g(
  'warning',
  '<path class="d" d="M10.27 4.5a2 2 0 0 1 3.46 0l7.07 12.25a2 2 0 0 1-1.73 3H4.93a2 2 0 0 1-1.73-3Z"/><path d="M12 9.5v4"/>' +
    dot(12, 16.6),
);
export const Success = g('success', CIRCLE + '<path d="M8.5 12.25l2.4 2.4 4.6-4.9"/>');
export const Dot = g('dot', '<circle cx="12" cy="12" r="8.75"/>' + dot(12, 12, 3.25));
export const Eye = g(
  'eye',
  '<path class="d" d="M2.75 12S6.25 5.5 12 5.5 21.25 12 21.25 12 17.75 18.5 12 18.5 2.75 12 2.75 12Z"/><circle cx="12" cy="12" r="2.75"/>',
);

// Views, layout and devices ------------------------------------------------------------------------
export const Grid = g(
  'grid',
  '<rect class="d" x="3.75" y="3.75" width="7" height="7" rx="1.75"/><rect class="d" x="13.25" y="3.75" width="7" height="7" rx="1.75"/><rect class="d" x="3.75" y="13.25" width="7" height="7" rx="1.75"/><rect class="d" x="13.25" y="13.25" width="7" height="7" rx="1.75"/>',
);
export const List = g(
  'list',
  dot(5, 6.5) + dot(5, 12) + dot(5, 17.5) + '<path d="M9 6.5h11M9 12h11M9 17.5h11"/>',
);
export const Columns = g(
  'columns',
  '<rect class="d" x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M9.25 4v16M14.75 4v16"/>',
);
export const Rows = g(
  'rows',
  '<rect class="d" x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M3.5 9.33h17M3.5 14.67h17"/>',
);
export const PictureInPicture = g(
  'picture-in-picture',
  '<path d="M20.5 10.5V7A2.5 2.5 0 0 0 18 4.5H6A2.5 2.5 0 0 0 3.5 7v10A2.5 2.5 0 0 0 6 19.5h4"/><rect class="d" x="13" y="13.5" width="8" height="6.5" rx="1.5"/>',
);
export const Monitor = g(
  'monitor',
  '<rect class="d" x="3" y="4" width="18" height="12.5" rx="2.5"/><path d="M12 16.5v3.5M8 20h8"/>',
);
export const Tablet = g(
  'tablet',
  '<rect class="d" x="5" y="3" width="14" height="18" rx="2.5"/><path d="M11 17.5h2"/>',
);
export const Phone = g(
  'phone',
  '<rect class="d" x="7" y="2.75" width="10" height="18.5" rx="2.5"/><path d="M11 18h2"/>',
);
export const Sun = g(
  'sun',
  '<circle class="d" cx="12" cy="12" r="4"/><path d="M18.9 12H21M16.88 16.88l1.48 1.48M12 18.9V21M7.12 16.88l-1.48 1.48M5.1 12H3M7.12 7.12 5.64 5.64M12 5.1V3M16.88 7.12l1.48-1.48"/>',
);
export const Moon = g(
  'moon',
  '<path class="d" d="M20 14.5A8.25 8.25 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
);
export const SunMoon = g(
  'sun-moon',
  '<circle cx="12" cy="12" r="4.25"/><path class="s" d="M12 7.75a4.25 4.25 0 0 0 0 8.5Z"/><path d="M18.9 12H21M16.88 16.88l1.48 1.48M12 18.9V21M7.12 16.88l-1.48 1.48M5.1 12H3M7.12 7.12 5.64 5.64M12 5.1V3M16.88 7.12l1.48-1.48"/>',
);

// Text ------------------------------------------------------------------------------------------------
export const Bold = g(
  'bold',
  '<path d="M7 5h5.75a3.5 3.5 0 0 1 0 7H7Zm0 7h6.75a3.5 3.5 0 0 1 0 7H7Z" stroke-width="2.25"/>',
);
export const Italic = g('italic', '<path d="M10 5h8M6 19h8M14 5l-4 14"/>');
export const Code = g('code', '<path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5"/>');
