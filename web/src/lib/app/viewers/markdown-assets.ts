/**
 * Relative image paths in a document (`![](./x.png)`, `![](../img/y.png)`) are files of the same Folio tree.
 * The viewers stay pure: they receive `resolveAsset(path)` from their host, and this module only does the path math.
 */

/** A path that points into the document's own tree (not a URL, a data URI or an in-page anchor). */
export function isRelativeAsset(src: string): boolean {
  const s = src.trim();
  return !!s && !s.startsWith('#') && !s.startsWith('//') && !/^[a-z][a-z0-9+.-]*:/i.test(s);
}

/**
 * The absolute tree path (`/projects/acme/diagram.png`) a relative reference points to, from the folder of the
 * document (`/projects/acme`). A leading `/` means the root; query and fragment are dropped; `..` cannot leave the
 * root (undefined, so nothing outside the tree is guessed).
 */
export function resolveAssetPath(dir: string, src: string): string | undefined {
  if (!isRelativeAsset(src)) return undefined;
  let rel = src
    .trim()
    .replace(/^<|>$/g, '')
    .replace(/[?#].*$/, '');
  try {
    rel = decodeURIComponent(rel);
  } catch {
    // keep the raw text: a stray % is a literal one
  }
  const parts = rel.startsWith('/') ? [] : dir.split('/').filter(Boolean);
  for (const seg of rel.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (!parts.length) return undefined;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.length ? '/' + parts.join('/') : undefined;
}
