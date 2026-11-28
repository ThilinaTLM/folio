import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// The Worker (`wrangler dev`) listens here; Vite proxies the API and the sandboxed content to it.
const WORKER = 'http://localhost:8787';
// The server replaces this placeholder with a per-response nonce (shared: CSP_NONCE_PLACEHOLDER).
const CSP_NONCE = '__FOLIO_CSP_NONCE__';

export default defineConfig({
  plugins: [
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
  server: {
    proxy: {
      '/api': { target: WORKER, changeOrigin: false },
      '/raw': { target: WORKER, changeOrigin: false },
    },
  },
  test: { include: ['src/**/*.test.ts'] },
});
