// Imported first by island.ts: Excalidraw reads `EXCALIDRAW_ASSET_PATH` while its module is evaluated (to decide where
// its fonts come from), which is before island.ts's own body runs. Without this it falls back to a CDN (esm.sh).
export const ASSET_PATH = '/excalidraw-assets/';
(window as unknown as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = ASSET_PATH;
