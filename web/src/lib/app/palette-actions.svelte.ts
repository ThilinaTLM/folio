/**
 * Command palette action registry. Screens contribute context actions while they are mounted:
 *
 *   onMount(() => registerActions(() => [
 *     { id: 'file:edit', label: 'Edit', icon: Pencil, shortcut: 'e', run: toggleEdit, when: () => canEdit },
 *   ]));
 *
 * `registerActions` takes a getter so labels and `when` stay reactive; it returns the unregister function.
 * Contributed actions appear in a "This page" group (and in the empty-query suggestions) above the global ones.
 * An action whose `id` matches a global one (`act:new-folder`, `act:upload`...) replaces it.
 */
import type { IconComponent } from '#lib/components/index.ts';

export interface PaletteAction {
  /** Unique, namespaced (`file:edit`). Reusing a global id (`act:*`) overrides that global action. */
  id: string;
  label: string;
  icon: IconComponent;
  keywords?: string[];
  /** Hint shown on the right (ui-sdk key string); registering the real shortcut is up to the screen. */
  shortcut?: string;
  run: () => void;
  /** Hidden while it returns false. */
  when?: () => boolean;
}

type Source = () => PaletteAction[];

let sources = $state<{ key: symbol; get: Source }[]>([]);

export function registerActions(get: Source): () => void {
  const key = Symbol('palette-actions');
  sources = [...sources, { key, get }];
  return () => {
    sources = sources.filter((s) => s.key !== key);
  };
}

/** The currently available contributed actions (reactive). */
export function contextActions(): PaletteAction[] {
  return sources.flatMap((s) => s.get()).filter((a) => !a.when || a.when());
}
