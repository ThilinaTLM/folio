/**
 * Helpers for libraries that style their output inline (KaTeX, Mermaid), under the app's strict CSP:
 * `style-src 'self' 'nonce-…'` blocks `style="…"` attributes parsed from markup or set with `setAttribute`, and
 * `<style>` elements without the nonce, but allows CSSOM (`el.style.cssText`, `setProperty`) and `<style nonce>`.
 * No `unsafe-inline`, no hashes: we move the styles into the allowed channels instead.
 */
import { EditorView } from '@codemirror/view';

/** The per-response nonce the Worker put into `<meta property="csp-nonce">` (empty in dev, where there is no CSP). */
export function cspNonce(): string {
  const v = document.querySelector<HTMLMetaElement>('meta[property="csp-nonce"]')?.content ?? '';
  return v === '__FOLIO_CSP_NONCE__' ? '' : v;
}

/** Style attributes and `<style>` elements in a markup string, moved into data attributes the CSP does not look at. */
export function protectStyles(html: string): string {
  return html
    .replace(
      /<style\b[^>]*>([\s\S]*?)<\/style>/gi,
      (_m, css: string) => `<desc data-csp-sheet="${encodeURIComponent(css)}"></desc>`,
    )
    .replace(
      /(<[a-zA-Z][^>]*?)\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/g,
      (_m, head: string, a?: string, b?: string) =>
        `${head} data-csp-style="${encodeURIComponent(decodeEntities(a ?? b ?? ''))}"`,
    );
}

function decodeEntities(s: string) {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Applies what `protectStyles` set aside: styles through CSSOM, sheets as `<style nonce>`. */
export function restoreStyles(root: Element) {
  for (const e of root.querySelectorAll<HTMLElement | SVGElement>('[data-csp-style]')) {
    e.style.cssText = decodeURIComponent(e.getAttribute('data-csp-style') ?? '');
    e.removeAttribute('data-csp-style');
  }
  for (const d of root.querySelectorAll('[data-csp-sheet]')) {
    const css = decodeURIComponent(d.getAttribute('data-csp-sheet') ?? '');
    const svg = d.namespaceURI === 'http://www.w3.org/2000/svg';
    const s = svg
      ? document.createElementNS('http://www.w3.org/2000/svg', 'style')
      : document.createElement('style');
    const n = cspNonce();
    if (n) s.setAttribute('nonce', n);
    s.textContent = css;
    d.replaceWith(s);
  }
}

/**
 * `el.innerHTML = sanitize(html)` for markup that carries inline styles (KaTeX, Mermaid): they are protected before
 * the string is parsed (a sanitizer parses it too) and applied afterwards.
 */
export function setHtml(el: Element, html: string, sanitize: (s: string) => string = (s) => s) {
  el.innerHTML = sanitize(protectStyles(html));
  restoreStyles(el);
}

let patched = 0;
// Captured when first needed, so this module can be imported where there is no DOM (tests).
let origSetAttribute: Element['setAttribute'];
let origCreateElementNS: Document['createElementNS'];
let origCreateElement: Document['createElement'];
let origParse: DOMParser['parseFromString'];

/**
 * Runs `fn` while `setAttribute('style', …)` goes through CSSOM and new `<style>` elements get the nonce:
 * what d3 (Mermaid) does while it measures and builds a diagram. Only for the duration of the call.
 */
export async function withInlineStylesAllowed<T>(fn: () => Promise<T>): Promise<T> {
  if (patched++ === 0) {
    origSetAttribute = Element.prototype.setAttribute;
    origCreateElementNS = Document.prototype.createElementNS;
    origCreateElement = Document.prototype.createElement;
    origParse = DOMParser.prototype.parseFromString;
    Element.prototype.setAttribute = function (this: Element, name: string, value: string) {
      if (name.toLowerCase() === 'style' && 'style' in this) {
        (this as HTMLElement).style.cssText = value;
        return;
      }
      return origSetAttribute.call(this, name, value);
    };
    const withNonce = <E extends Element>(e: E) => {
      if (e.localName === 'style') {
        const n = cspNonce();
        if (n) origSetAttribute.call(e, 'nonce', n);
      }
      return e;
    };
    Document.prototype.createElementNS = function (
      this: Document,
      ns: string | null,
      name: string,
      o?: ElementCreationOptions,
    ) {
      return withNonce(origCreateElementNS.call(this, ns, name, o as never) as Element);
    } as typeof Document.prototype.createElementNS;
    Document.prototype.createElement = function (
      this: Document,
      name: string,
      o?: ElementCreationOptions,
    ) {
      return withNonce(origCreateElement.call(this, name, o));
    } as typeof Document.prototype.createElement;
    // Mermaid sanitizes its SVG with its own DOMPurify, which parses it: keep the styles out of that parse.
    DOMParser.prototype.parseFromString = function (
      this: DOMParser,
      s: string,
      t: DOMParserSupportedType,
    ) {
      // DOMPurify hands over TrustedHTML where the browser has Trusted Types: its string value is what gets parsed.
      return origParse.call(this, protectStyles(String(s)), t);
    };
  }
  try {
    return await fn();
  } finally {
    if (--patched === 0) {
      Element.prototype.setAttribute = origSetAttribute;
      Document.prototype.createElementNS = origCreateElementNS;
      Document.prototype.createElement = origCreateElement;
      DOMParser.prototype.parseFromString = origParse;
    }
  }
}

/** CodeMirror's `<style>` gets the page nonce (no-op where there is no CSP, as in dev). */
export function cspNonceExtension() {
  const n = cspNonce();
  return n ? EditorView.cspNonce.of(n) : [];
}
