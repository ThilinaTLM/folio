/**
 * The design showcase (/design/screens) runs the real app inside same-origin frames named `folio-showcase…`, on
 * fixture data. In such a frame nothing is persisted (no IndexedDB snapshot, no saved window layout) and no request
 * leaves the page (lib/design/showcase installs a fixture server in hooks.client.ts), so it never touches an account.
 */
export const inShowcase: boolean = (() => {
  if (typeof window === 'undefined' || window.top === window) return false;
  if (!window.name.startsWith('folio-showcase')) return false;
  try {
    return window.parent.location.origin === location.origin;
  } catch {
    return false; // a cross-origin parent: not ours
  }
})();
