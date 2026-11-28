import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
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

export default defineConfig({
  plugins: [
    noAnnouncerStyle,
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
