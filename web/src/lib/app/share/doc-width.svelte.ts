/**
 * The reader's measure for a shared Markdown document (PublicFile): narrow, medium (default), wide or full.
 * Remembered per browser; not in the design showcase, so its frames stay as designed.
 */
import { inShowcase } from '#lib/showcase.ts';

export type DocWidth = 'narrow' | 'medium' | 'wide' | 'full';
export const docWidths: { value: DocWidth; label: string }[] = [
  { value: 'narrow', label: 'Narrow' },
  { value: 'medium', label: 'Medium' },
  { value: 'wide', label: 'Wide' },
  { value: 'full', label: 'Full width' },
];

const KEY = 'folio-doc-width';
const isWidth = (v: unknown): v is DocWidth => docWidths.some((w) => w.value === v);
const saved = (): DocWidth => {
  const v = typeof localStorage !== 'undefined' && !inShowcase ? localStorage.getItem(KEY) : null;
  return isWidth(v) ? v : 'medium';
};

class DocWidthPref {
  current = $state<DocWidth>(saved());
  set(v: string) {
    if (!isWidth(v)) return;
    this.current = v;
    if (typeof localStorage !== 'undefined' && !inShowcase) localStorage.setItem(KEY, v);
  }
}
export const docWidth = new DocWidthPref();
