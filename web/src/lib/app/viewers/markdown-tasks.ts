/**
 * Task list items (`- [ ] item`) as one-character edits of the source: the Read view and the Live editor toggle a
 * box by flipping the space or `x` inside the brackets, and nothing else in the file changes.
 */
import { markdownLanguage } from '@codemirror/lang-markdown';
import { splitFrontMatter } from './markdown-front.ts';

/** Offsets of the `[` of every task marker in the document, in order (front matter and code are skipped). */
export function taskMarkers(source: string): number[] {
  const { body, offset } = splitFrontMatter(source);
  const out: number[] = [];
  const cursor = markdownLanguage.parser.parse(body).cursor();
  do {
    if (cursor.name === 'TaskMarker') out.push(offset + cursor.from);
  } while (cursor.next());
  return out;
}

/**
 * The source with the `index`th task set to `checked` (or flipped when omitted); null when there is no such task,
 * or it already has that state.
 */
export function toggleTask(source: string, index: number, checked?: boolean): string | null {
  const at = taskMarkers(source)[index];
  if (at === undefined) return null;
  const mark = source.slice(at, at + 3);
  const was = /^\[[xX]\]$/.test(mark);
  if (!was && mark !== '[ ]') return null;
  const next = checked ?? !was;
  if (next === was) return null;
  return source.slice(0, at + 1) + (next ? 'x' : ' ') + source.slice(at + 2);
}
