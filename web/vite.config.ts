import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vitest/config';

// The Worker (`wrangler dev`) listens here; Vite proxies the API and the sandboxed content to it.
const WORKER = 'http://localhost:8787';
// The server replaces this placeholder with a per-response nonce (shared: CSP_NONCE_PLACEHOLDER).
const CSP_NONCE = '__FOLIO_CSP_NONCE__';

// SvelteKit's route announcer is a static `style="…"` attribute in its root component, which the app CSP blocks. The same
// rules are in lib/styles/base.css (#svelte-announcer), so the attribute can go.
const noAnnouncerStyle = {
  name: 'folio:csp-announcer-style',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!id.endsWith('@sveltejs/kit/src/runtime/components/root.svelte')) return;
    return code.replace(/\n\s*style="position: absolute;[^"]*"/, '');
  },
};

// PDF.js reads CJK character maps, the 14 standard fonts and (with WebAssembly off, which the app CSP requires) the
// JS fallbacks of its JPEG 2000 and JBIG2 decoders at run time. They are served from our own origin under
// /_app/pdfjs/ (the Worker's static-asset path, so wrangler.jsonc needs nothing): files from node_modules, in dev by a
// middleware and in the build as emitted assets. PdfViewer.svelte points PDF.js at this folder.
const PDFJS_BASE = '/_app/pdfjs/';
const pdfjsAssets = (() => {
  const root = join(dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')));
  const list = () =>
    (['cmaps', 'standard_fonts', 'wasm'] as const).flatMap((dir) =>
      readdirSync(join(root, dir))
        .filter((f) => dir !== 'wasm' || f.endsWith('_nowasm_fallback.js'))
        .map((f) => ({ name: `${dir}/${f}`, path: join(root, dir, f) })),
    );
  const type = (n: string) =>
    n.endsWith('.js')
      ? 'text/javascript'
      : /\.(bcmap|pfb|ttf)$/.test(n)
        ? 'application/octet-stream'
        : 'text/plain';
  return {
    name: 'folio:pdfjs-assets',
    configureServer(server: import('vite').ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const name = decodeURIComponent((req.url ?? '').split('?')[0]!);
        if (!name.startsWith(PDFJS_BASE)) return next();
        const hit = list().find((f) => PDFJS_BASE + f.name === name);
        if (!hit) return next();
        res.setHeader('content-type', type(hit.name));
        res.end(readFileSync(hit.path));
      });
    },
    generateBundle(this: import('vite').Rollup.PluginContext) {
      for (const f of list())
        this.emitFile({
          type: 'asset',
          fileName: `_app/pdfjs/${f.name}`,
          source: readFileSync(f.path),
        });
    },
  };
})();

export default defineConfig({
  plugins: [
    noAnnouncerStyle,
    pdfjsAssets,
    sveltekit({
      preprocess: vitePreprocess(),
      // SPA: served by the Cloudflare Worker's ASSETS binding, which falls back to index.html.
      adapter: adapter({
        pages: 'dist',
        assets: 'dist',
        fallback: 'index.html',
        precompress: false,
        strict: true,
      }),
    }),
  ],
  // Vite adds this nonce to the tags it injects (module scripts, stylesheets, preloads) in the built index.html.
  html: { cspNonce: CSP_NONCE },
  // No data: URIs (font-src is 'self'): KaTeX's fonts and other small assets stay files.
  build: { assetsInlineLimit: 0 },
  server: {
    proxy: {
      '/api': { target: WORKER, changeOrigin: false },
      '/raw': { target: WORKER, changeOrigin: false },
    },
  },
  test: { include: ['src/**/*.test.ts'] },
});
