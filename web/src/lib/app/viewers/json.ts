/** JSON helpers for the text viewer: where a document stops parsing, and a view-only pretty-printer. */

export interface JsonProblem {
  message: string;
  /** 1-based line of the error, when the engine says where. */
  line?: number;
}

/** `null` when `text` is valid JSON, else the parser's message and (when known) the line it points at. */
export function jsonProblem(text: string): JsonProblem | null {
  try {
    JSON.parse(text);
    return null;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { message, line: errorLine(text, message) };
  }
}

function errorLine(text: string, message: string): number | undefined {
  const lc = /line (\d+) column \d+/i.exec(message);
  if (lc) return Number(lc[1]);
  const pos = /position (\d+)/i.exec(message);
  if (pos) return lineAt(text, Number(pos[1]));
  // Newer engines quote a snippet instead of a position: find the offset ourselves.
  const at = errorOffset(text);
  return at === null ? undefined : lineAt(text, at);
}

/** Offset of the first character that makes `text` invalid JSON (the end, if it stops short); null if valid. */
export function errorOffset(text: string): number | null {
  const n = text.length;
  let i = 0;
  const ws = () => {
    while (i < n && /[ \t\n\r]/.test(text[i]!)) i++;
  };
  const lit = (w: string) => {
    if (!text.startsWith(w, i)) return false;
    i += w.length;
    return true;
  };
  const value = (): boolean => {
    ws();
    const c = text[i];
    if (c === '{') {
      i++;
      ws();
      if (text[i] === '}') return !!i++;
      for (;;) {
        ws();
        if (text[i] !== '"' || !string()) return false;
        ws();
        if (text[i++] !== ':') return (i--, false);
        if (!value()) return false;
        ws();
        if (text[i] === ',') i++;
        else if (text[i] === '}') return !!i++;
        else return false;
      }
    }
    if (c === '[') {
      i++;
      ws();
      if (text[i] === ']') return !!i++;
      for (;;) {
        if (!value()) return false;
        ws();
        if (text[i] === ',') i++;
        else if (text[i] === ']') return !!i++;
        else return false;
      }
    }
    if (c === '"') return string();
    if (lit('true') || lit('false') || lit('null')) return true;
    const num = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 400));
    if (num) return !!(i += num[0].length);
    return false;
  };
  const string = (): boolean => {
    i++;
    while (i < n) {
      const c = text[i]!;
      if (c === '"') return !!i++;
      if (c < ' ') return false;
      if (c === '\\') {
        if (
          text[i + 1] === 'u'
            ? !/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))
            : !'"\\/bfnrt'.includes(text[i + 1] ?? ' ')
        )
          return false;
        i += text[i + 1] === 'u' ? 6 : 2;
      } else i++;
    }
    return false;
  };
  if (!value()) return i;
  ws();
  return i < n ? i : null;
}

function lineAt(text: string, pos: number): number {
  let n = 1;
  const end = Math.min(pos, text.length);
  for (let i = 0; i < end; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

/**
 * Re-indents valid JSON with two spaces. Works on the text, not on parsed values, so number literals
 * (big integers, `1.0`), key order and string escapes come out exactly as written.
 */
export function formatJson(text: string, indent = '  '): string {
  let out = '';
  let depth = 0;
  const n = text.length;
  const nextSignificant = (from: number) => {
    let j = from;
    while (j < n && /\s/.test(text[j]!)) j++;
    return text[j];
  };
  for (let i = 0; i < n; i++) {
    const c = text[i]!;
    if (c === '"') {
      let j = i + 1;
      while (j < n && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === '{' || c === '[') {
      const close = c === '{' ? '}' : ']';
      if (nextSignificant(i + 1) === close) {
        out += c + close;
        i = text.indexOf(close, i + 1);
      } else {
        depth++;
        out += c + '\n' + indent.repeat(depth);
      }
    } else if (c === '}' || c === ']') {
      depth--;
      out += '\n' + indent.repeat(depth) + c;
    } else if (c === ',') out += ',\n' + indent.repeat(depth);
    else if (c === ':') out += ': ';
    else if (!/\s/.test(c)) out += c;
  }
  return out;
}
