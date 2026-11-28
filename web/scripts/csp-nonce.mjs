// SvelteKit writes the SPA fallback itself, so Vite's `html.cspNonce` never sees its inline bootstrap <script>.
// Give every inline script (and style) in dist/index.html the nonce placeholder the Worker replaces per response.
import { readFileSync, writeFileSync } from 'node:fs';

const PLACEHOLDER = '__FOLIO_CSP_NONCE__';
const file = new URL('../dist/index.html', import.meta.url);
let html = readFileSync(file, 'utf8');
html = html.replace(/<(script|style)(?![^>]*\bnonce=)([^>]*)>/g, (m, tag, rest) =>
  /\bsrc=/.test(rest) ? m : `<${tag} nonce="${PLACEHOLDER}"${rest}>`,
);
writeFileSync(file, html);
const inline = [...html.matchAll(/<(?:script|style)\b[^>]*>/g)].map((m) => m[0]);
if (inline.some((t) => !t.includes('nonce=') && !/\bsrc=/.test(t)))
  throw new Error('an inline tag has no nonce');
console.log(`csp-nonce: ${inline.length} inline tag(s) carry the placeholder`);
