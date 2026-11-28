/**
 * The one place keyboard shortcuts are registered. It wraps ui-sdk's shared `shortcuts`
 * (one key listener per page; shortcuts pause while a modal is open and while typing in a field,
 * unless they use Cmd/Ctrl or set `allowInInput`) and keeps a catalog for the `?` dialog.
 *
 *   onMount(() => defineShortcut({ keys: 'g t', ... }))   // returns the unregister function
 *
 * Keys use ui-sdk syntax: `mod+k`, `shift+/`, `alt+arrowup`, `j`, `delete`, `escape`.
 * Register from a component's `$effect` / `onMount` so shortcuts live exactly as long as the screen.
 */
import { registerShortcut, shortcuts } from '@ui-sdk/core/shortcuts';
import { displayKey } from '#lib/keys.ts';

export interface ShortcutDef {
  /** ui-sdk key string, or several alternatives (`['j', 'arrowdown']`) that share one handler. */
  keys: string | string[];
  /** Shown in the shortcuts dialog. */
  description: string;
  /** Section title in the dialog: 'Navigation', 'Listing', 'General'… */
  group: string;
  run: (event: KeyboardEvent) => void;
  /** Checked on every key press; the shortcut runs only while it returns true. */
  when?: () => boolean;
  allowInInput?: boolean;
  repeat?: boolean;
  /** Keys shown in the dialog instead of the real ones (e.g. `['↑', '↓']`). */
  display?: string[];
}

export interface CatalogEntry {
  keys: string[];
  description: string;
  group: string;
}

const catalog = new Map<symbol, CatalogEntry>();

/** Prefix key of a chord (like the `g` in `g t`) that is waiting for its second key. */
let armed: string | null = null;
let armTimer: ReturnType<typeof setTimeout> | undefined;

/** One registration per prefix key, shared by every chord that starts with it. */
const prefixes = new Map<string, { off: () => void; refs: number }>();

function usePrefix(first: string): () => void {
  let entry = prefixes.get(first);
  if (!entry) {
    const off = registerShortcut(first, () => {
      armed = first;
      clearTimeout(armTimer);
      armTimer = setTimeout(() => (armed = null), 1000);
    });
    entry = { off, refs: 0 };
    prefixes.set(first, entry);
  }
  entry.refs++;
  const e = entry;
  return () => {
    if (--e.refs === 0) {
      e.off();
      prefixes.delete(first);
    }
  };
}

/** Chords are two keys separated by a space (`g t`); the second key must follow within a second. */
function registerChord(chord: string, def: ShortcutDef): (() => void)[] {
  const [first, second] = chord.split(/\s+/);
  return [
    usePrefix(first),
    registerShortcut(
      second,
      (e) => {
        armed = null;
        def.run(e);
      },
      { when: () => armed === first && (def.when?.() ?? true), description: def.description },
    ),
  ];
}

export function defineShortcut(def: ShortcutDef): () => void {
  const list = Array.isArray(def.keys) ? def.keys : [def.keys];
  const offs = list.flatMap((k) =>
    /\s/.test(k)
      ? registerChord(k, def)
      : [
          registerShortcut(k, def.run, {
            description: def.description,
            when: def.when,
            allowInInput: def.allowInInput,
            repeat: def.repeat,
          }),
        ],
  );
  const id = Symbol(def.description);
  catalog.set(id, {
    keys: def.display ?? list.map(displayKey),
    description: def.description,
    group: def.group,
  });
  return () => {
    offs.forEach((off) => off());
    catalog.delete(id);
  };
}

/** Register several at once; returns one unregister function. */
export function defineShortcuts(defs: ShortcutDef[]): () => void {
  const offs = defs.map(defineShortcut);
  return () => offs.forEach((off) => off());
}

/** Everything registered, grouped, for the shortcuts dialog. */
export function shortcutGroups(): { group: string; entries: CatalogEntry[] }[] {
  const groups = new Map<string, CatalogEntry[]>();
  for (const e of catalog.values()) groups.set(e.group, [...(groups.get(e.group) ?? []), e]);
  const rank = (g: string) => ['General', 'Navigation', 'Listing'].indexOf(g) + 1 || 99;
  return [...groups]
    .map(([group, entries]) => ({ group, entries }))
    .sort((a, b) => rank(a.group) - rank(b.group));
}

/** Re-exported so app code keeps one import for shortcuts; primitives import from `#lib/keys.ts`. */
export { displayKey, shortcuts };
