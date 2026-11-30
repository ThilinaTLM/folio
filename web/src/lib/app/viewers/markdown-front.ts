/**
 * YAML front matter: a leading `---` block that agents and static-site tools put at the top of a document.
 * It is never rendered as Markdown or HTML; the viewer shows it as a small properties block of plain text,
 * and the editor styles it as source. The file's bytes are not touched.
 */

export interface FrontMatter {
  /** The YAML between the fences, without them. */
  yaml: string;
  /** Characters from the start of the document to the first character after the closing fence's line break. */
  length: number;
}

const OPEN = /^\uFEFF?---[ \t]*\r?\n/;
const CLOSE = /^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
/** Past this many characters a leading `---` is not treated as front matter (a runaway thematic break). */
const MAX = 20_000;

/** The front matter at the start of `source`, or null when it does not open with a closed `---` block. */
export function frontMatter(source: string): FrontMatter | null {
  const open = OPEN.exec(source);
  if (!open) return null;
  let pos = open[0].length;
  const start = pos;
  while (pos < source.length && pos < MAX) {
    const nl = source.indexOf('\n', pos);
    const line = source.slice(pos, nl === -1 ? source.length : nl + 1);
    const close = CLOSE.exec(line);
    if (close) {
      return {
        yaml: source.slice(start, pos).replace(/\r?\n$/, ''),
        length: pos + close[0].length,
      };
    }
    if (nl === -1) return null;
    pos = nl + 1;
  }
  return null;
}

/** `{ front, body, offset }`: `body` is what follows the front matter and `offset` where it starts in `source`. */
export function splitFrontMatter(source: string): {
  front: FrontMatter | null;
  body: string;
  offset: number;
} {
  const front = frontMatter(source);
  return front
    ? { front, body: source.slice(front.length), offset: front.length }
    : { front: null, body: source, offset: 0 };
}

export interface Property {
  key: string;
  value: string;
}

const unquote = (s: string) => {
  const t = s.trim();
  const q = t[0];
  return t.length >= 2 && (q === '"' || q === "'") && t.endsWith(q) ? t.slice(1, -1) : t;
};

/**
 * Top-level `key: value` pairs of a front matter block, for display only. Lists (`[a, b]` or `- a` lines) become
 * "a, b"; nested maps and block scalars are shown as their text. This is not a YAML parser, and its output is
 * always rendered as text, never as HTML.
 */
export function properties(yaml: string): Property[] {
  const out: { key: string; parts: string[] }[] = [];
  for (const raw of yaml.split(/\r?\n/)) {
    if (!raw.trim() || raw.trimStart().startsWith('#')) continue;
    const m = /^([^\s#:][^:]*):(?:\s+(.*))?\s*$/.exec(raw);
    if (m && !/^-\s/.test(raw)) {
      out.push({ key: unquote(m[1]!), parts: m[2] ? [m[2]] : [] });
    } else if (out.length) {
      out[out.length - 1]!.parts.push(raw.trim().replace(/^-\s+/, ''));
    }
  }
  return out.map(({ key, parts }) => {
    const joined = parts.join(', ').trim();
    const list = /^\[(.*)\]$/.exec(joined);
    const value = list
      ? list[1]!.split(',').map(unquote).filter(Boolean).join(', ')
      : unquote(joined);
    return { key, value: value.replace(/^[|>][+-]?,?\s*/, '') };
  });
}
