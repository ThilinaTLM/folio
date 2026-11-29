// Runs before any route code. Zod probes for `new Function` support (JIT) and the app CSP has no 'unsafe-eval': the
// probe is caught but still reported as a violation. Turn the JIT off so it never runs; parsing is not on a hot path.
import { z } from 'zod';
import { inShowcase } from '#lib/showcase.ts';

z.config({ jitless: true });

// Excalidraw builds its @font-face list when its module is evaluated and reads this global then; without it the list
// points at a CDN (esm.sh), which the CSP refuses. Set it before any lazy chunk can load (static/excalidraw-assets).
(window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH =
  '/excalidraw-assets/';

// Excalidraw also lists its CDN as a font source and ends up requesting it (font-src 'self' refuses). Point any such
// source at our copy of the same files.
const CDN_FONTS = /https:\/\/esm\.sh\/@excalidraw\/excalidraw@[^/]+\/dist\/prod\//g;
const NativeFontFace = window.FontFace;
window.FontFace = class extends NativeFontFace {
  constructor(family: string, source: string | BufferSource, descriptors?: FontFaceDescriptors) {
    super(
      family,
      typeof source === 'string' ? source.replace(CDN_FONTS, '/excalidraw-assets/') : source,
      descriptors,
    );
  }
};

// A design-showcase frame (/design/screens): the real app on fixture data, driven into one state. Loaded only there.
export async function init() {
  if (!inShowcase) return;
  const { serveFixtures } = await import('#lib/design/showcase/fixture-server.ts');
  serveFixtures();
  const { holdPopupsOpen, readScene, runScene } = await import('#lib/design/showcase/scene.ts');
  holdPopupsOpen();
  const spec = readScene();
  const start = () => setTimeout(() => void runScene(spec), 900);
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
}
