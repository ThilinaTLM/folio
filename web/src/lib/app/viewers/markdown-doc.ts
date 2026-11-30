/**
 * The Markdown editor's document state. Files keep their native bytes, so the editor must hand back exactly what it
 * was given: CodeMirror normally splits on every line-break style and joins with `\n`, which would rewrite a CRLF
 * file on the first save. Here the line separator is the one the file uses (CRLF if it has any, else LF only, so a
 * stray `\r` is kept as a character), and the text is always read back with `readDoc`.
 */
import { EditorState, type Extension } from '@codemirror/state';

export const separatorOf = (text: string): '\r\n' | '\n' => (text.includes('\r\n') ? '\r\n' : '\n');

export function docState(text: string, extensions: Extension = []): EditorState {
  return EditorState.create({
    doc: text,
    extensions: [EditorState.lineSeparator.of(separatorOf(text)), extensions],
  });
}

/** The document as bytes-as-text, with the file's own line breaks. */
export const readDoc = (state: EditorState): string => state.sliceDoc();
