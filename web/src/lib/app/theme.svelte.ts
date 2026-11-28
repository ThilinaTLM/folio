/**
 * The resolved color scheme, one reactive source of truth. `colorScheme` (lib/preferences.ts) puts
 * `data-color-scheme="system|light|dark"` on <html>; "system" follows the OS. Everything that cannot
 * follow the CSS variables on its own (Mermaid, Excalidraw, the draw.io frame, iframes) reads
 * `scheme.dark` and re-runs when it flips.
 */
function resolve(): boolean {
  if (typeof document === 'undefined') return false;
  const v = document.documentElement.getAttribute('data-color-scheme');
  if (v === 'dark') return true;
  if (v === 'light') return false;
  return matchMedia('(prefers-color-scheme: dark)').matches;
}

class Scheme {
  dark = $state(resolve());
  get name(): 'light' | 'dark' {
    return this.dark ? 'dark' : 'light';
  }
  /** A semantic color token (`--color-surface`) resolved to an rgb() string for the current scheme
   *  (tokens use light-dark(), so the custom property itself is not a color yet: a probe element resolves it). */
  token(name: string): string {
    void this.dark;
    const probe = document.createElement('i');
    probe.style.cssText = `position:absolute;visibility:hidden;background-color:var(${name})`;
    document.documentElement.append(probe);
    const c = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return c;
  }
}

export const scheme = new Scheme();

const listeners = new Set<() => void>();
/** For plain modules that cannot use runes: runs `fn` after the resolved scheme flips. Returns the unsubscribe. */
export function onSchemeChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

if (typeof document !== 'undefined') {
  const update = () => {
    const d = resolve();
    if (d === scheme.dark) return;
    scheme.dark = d;
    listeners.forEach((fn) => fn());
  };
  new MutationObserver(update).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-color-scheme'],
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', update);
}
