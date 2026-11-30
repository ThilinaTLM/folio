/** Pure helpers of PdfViewer. */

/** Where vite.config.ts serves PDF.js's character maps, standard fonts and JS decoder fallbacks (our own origin). */
export const PDFJS_BASE = '/_app/pdfjs/';

/** Only http(s) and mailto links are live; everything else (javascript:, data:, file:, ftp:, tel:) is inert. */
export function isSafeLink(url: string): boolean {
  const u = URL.parse(url.trim());
  return !!u && ['http:', 'https:', 'mailto:'].includes(u.protocol);
}

/** The page typed into the page field (1 … `pages`), or undefined for anything else. */
export function pageFromInput(text: string, pages: number): number | undefined {
  const t = text.trim();
  if (!/^\d{1,6}$/.test(t)) return undefined;
  return Math.min(pages, Math.max(1, Number(t)));
}
