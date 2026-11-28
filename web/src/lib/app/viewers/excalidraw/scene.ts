/** Excalidraw scene JSON, parsed without React so the wrapper can validate before loading the island. */
export interface Scene {
  elements: readonly Record<string, unknown>[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
}

export type ParsedScene = { ok: true; scene: Scene } | { ok: false; error: string };

export function parseScene(text: string): ParsedScene {
  if (!text.trim()) return { ok: true, scene: { elements: [], appState: {}, files: {} } };
  try {
    const data = JSON.parse(text) as Partial<Scene> & { type?: string };
    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      (data.type && data.type !== 'excalidraw') ||
      !Array.isArray(data.elements)
    ) {
      return {
        ok: false,
        error: 'This is not an Excalidraw scene (expected {"type":"excalidraw","elements":[…]}).',
      };
    }
    return {
      ok: true,
      scene: { elements: data.elements, appState: data.appState ?? {}, files: data.files ?? {} },
    };
  } catch (e) {
    return { ok: false, error: `Invalid JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
}
