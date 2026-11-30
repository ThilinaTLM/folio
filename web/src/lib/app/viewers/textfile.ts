/** Reading a file's bytes as text for the text viewer: size caps, and a sniff for files with unknown extensions. */

/** Text files are shown up to this many bytes; CodeMirror draws only the viewport, so this is a memory bound. */
export const MAX_TEXT_BYTES = 5 * 1024 * 1024;
/** Unknown-extension files are only sniffed (and shown) up to this size. */
export const SNIFF_MAX_SIZE = 1024 * 1024;
const SNIFF_BYTES = 8 * 1024;

/** True when the first 8 KB are UTF-8 (a character cut at the 8 KB edge is fine) with no NUL bytes. */
export function looksLikeText(head: Uint8Array): boolean {
  const bytes = head.subarray(0, SNIFF_BYTES);
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes, {
      stream: bytes.length === SNIFF_BYTES,
    });
    return true;
  } catch {
    return false;
  }
}

/** Sniffs a blob (see `looksLikeText`) reading only its first 8 KB. */
export async function blobLooksLikeText(blob: Blob): Promise<boolean> {
  return looksLikeText(new Uint8Array(await blob.slice(0, SNIFF_BYTES).arrayBuffer()));
}

/** The blob as text, at most `max` bytes; `cut` when there was more. A character split by the cut is dropped. */
export async function readText(
  blob: Blob,
  max = MAX_TEXT_BYTES,
): Promise<{ text: string; cut: boolean }> {
  const cut = blob.size > max;
  const bytes = new Uint8Array(await (cut ? blob.slice(0, max) : blob).arrayBuffer());
  const text = new TextDecoder('utf-8').decode(bytes, { stream: cut });
  return { text: text.charCodeAt(0) === 0xfeff ? text.slice(1) : text, cut };
}
