import tokensCss from './styles/tokens.css?raw';

export type TokenLayer = 'primitive' | 'semantic';

export interface Token {
  /** `--color-bg` */
  name: string;
  /** Declared value, e.g. `light-dark(var(--gray-0), var(--gray-950))` */
  declared: string;
  description: string;
  group: string;
  layer: TokenLayer;
}

const LINE = /^\s*(--[\w-]+)\s*:\s*(.+?);\s*(?:\/\*\s*(.*?)\s*\*\/)?\s*$/;
const MARKER = /^\s*\/\*\s*@(layer|group)\s+(.+?)\s*\*\/\s*$/;

/** Parse tokens.css (single source of truth): names, declared values, descriptions, groups. */
export function parseTokens(css: string): Token[] {
  const tokens: Token[] = [];
  let layer: TokenLayer = 'primitive';
  let group = '';
  for (const line of css.split('\n')) {
    const marker = MARKER.exec(line);
    if (marker) {
      if (marker[1] === 'layer') layer = marker[2] as TokenLayer;
      else group = marker[2];
      continue;
    }
    const decl = LINE.exec(line);
    if (decl) {
      tokens.push({ name: decl[1], declared: decl[2], description: decl[3] ?? '', group, layer });
    }
  }
  return tokens;
}

export const tokens: Token[] = parseTokens(tokensCss);

export const primitiveTokens = tokens.filter((t) => t.layer === 'primitive');
export const semanticTokens = tokens.filter((t) => t.layer === 'semantic');

export function groupBy(list: Token[]): { group: string; tokens: Token[] }[] {
  const out: { group: string; tokens: Token[] }[] = [];
  for (const token of list) {
    let bucket = out.find((b) => b.group === token.group);
    if (!bucket) out.push((bucket = { group: token.group, tokens: [] }));
    bucket.tokens.push(token);
  }
  return out;
}

/** Tokens whose name starts with one of the prefixes. */
export function withPrefix(list: Token[], ...prefixes: string[]): Token[] {
  return list.filter((t) => prefixes.some((p) => t.name.startsWith(p)));
}

/** Read computed (resolved) custom-property values from an element. Browser only. */
export function readValues(
  list: Token[],
  el: Element = document.documentElement,
): Record<string, string> {
  const style = getComputedStyle(el);
  return Object.fromEntries(list.map((t) => [t.name, style.getPropertyValue(t.name).trim()]));
}
