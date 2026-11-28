/**
 * The Excalidraw island: a tiny React root. This module (and React, ReactDOM and Excalidraw with it)
 * is only ever reached through `import('./island.ts')` from ExcalidrawEditor.svelte, so it lands in
 * its own lazy chunk and the rest of the app has no React.
 */
import { ASSET_PATH } from './asset-path.ts';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { Excalidraw, restoreElements, serializeAsJSON } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import type { Scene } from './scene.ts';

/** Fonts are static files on our own origin (copied by scripts/copy-excalidraw-assets.mjs), so the CSP holds. */
export { ASSET_PATH };

export interface IslandOptions {
  scene: Scene;
  readonly: boolean;
  dark: boolean;
  /** Called with the scene JSON whenever it differs from the last one loaded or emitted. */
  onchange: (json: string) => void;
}

export interface Island {
  /** Replace the scene (an external change, not an echo of our own). */
  setScene(scene: Scene): void;
  setOptions(o: { readonly?: boolean; dark?: boolean }): void;
  unmount(): void;
}

type Anyish = any; // Excalidraw's element/appState types are internal-heavy; the JSON is our contract

export function mount(el: HTMLElement, opts: IslandOptions): Island {
  (window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = ASSET_PATH;
  const root = createRoot(el);
  let api: ExcalidrawImperativeAPI | null = null;
  let readonly = opts.readonly;
  let dark = opts.dark;
  let last = '';

  // A scene's default white page is drawn transparent so the window's own surface shows through (Folio's
  // light and dark surface, not Excalidraw's white and near-black). The file keeps its real colour: it is put
  // back when the scene is serialised. A colour the author chose is left alone.
  let page = '#ffffff';
  const isPaper = (c?: string) => !c || /^(#fff(fff)?|white|transparent)$/i.test(c);
  const initial = (s: Scene): Anyish => ({
    elements: restoreElements(s.elements as Anyish, null),
    appState: {
      ...s.appState,
      viewBackgroundColor: isPaper(s.appState?.viewBackgroundColor as string | undefined)
        ? 'transparent'
        : s.appState?.viewBackgroundColor,
      collaborators: new Map(),
    },
    files: s.files,
    scrollToContent: true,
  });
  page = (opts.scene.appState?.viewBackgroundColor as string | undefined) || page;
  if (/^transparent$/i.test(page)) page = '#ffffff';
  const first = initial(opts.scene);
  // Excalidraw normalises a scene on load (defaults, ids), so its first onChange is the baseline,
  // not an edit: only later differences are reported.
  let baselined = false;

  function render() {
    root.render(
      createElement(Excalidraw as Anyish, {
        initialData: first,
        excalidrawAPI: (a: ExcalidrawImperativeAPI) => (api = a),
        viewModeEnabled: readonly,
        theme: dark ? 'dark' : 'light',
        // Nothing here talks to a server: no sign-in, no library hosting, no file picker to disk.
        UIOptions: {
          canvasActions: {
            loadScene: false,
            saveToActiveFile: false,
            saveAsImage: true,
            export: false,
            toggleTheme: false,
          },
        },
        onChange: (elements: Anyish, appState: Anyish, files: Anyish) => {
          const json = serializeAsJSON(
            elements,
            appState.viewBackgroundColor === 'transparent'
              ? { ...appState, viewBackgroundColor: page }
              : appState,
            files,
            'local',
          );
          if (!baselined) {
            baselined = true;
            last = json;
            return;
          }
          if (json === last) return;
          last = json;
          if (readonly) return;
          opts.onchange(json);
        },
      }),
    );
  }
  render();

  return {
    setScene(scene) {
      const bg = scene.appState?.viewBackgroundColor as string | undefined;
      page = bg && !/^transparent$/i.test(bg) ? bg : '#ffffff';
      const s = initial(scene);
      baselined = false; // the next onChange re-baselines on the new scene
      api?.updateScene({
        elements: s.elements,
        appState: s.appState,
        captureUpdate: 'NEVER' as Anyish,
      });
      const files = Object.values(scene.files ?? {});
      if (files.length) api?.addFiles(files as Anyish);
      api?.scrollToContent(undefined, { fitToContent: true });
    },
    setOptions(o) {
      if (o.readonly !== undefined) readonly = o.readonly;
      if (o.dark !== undefined) dark = o.dark;
      render();
    },
    unmount() {
      root.unmount();
    },
  };
}
