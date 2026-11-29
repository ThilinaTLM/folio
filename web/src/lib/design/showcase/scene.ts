/**
 * Drives a showcase frame into the state a scene shows (a menu open, the palette up, a node selected) with the same
 * events a person would make. The steps ride in the frame's name, `folio-showcase {"steps":[…]}`, set by Scene.svelte.
 *
 * A target is a CSS selector, optionally `@text`: the first match whose aria-label or text is exactly that text
 * (`button@New folder`, `[data-node]@acme`).
 */
export type Step =
  | ['click' | 'shiftclick' | 'dblclick' | 'contextmenu' | 'hover' | 'focus', string]
  | ['key', string]
  | ['type', string, string]
  | ['wait', number];

export interface SceneSpec {
  steps?: Step[];
  /** Nobody is signed in (the sign-in page). */
  signedOut?: boolean;
}

export function readScene(): SceneSpec {
  const raw = window.name.replace(/^folio-showcase\s*/, '');
  try {
    return raw ? (JSON.parse(raw) as SceneSpec) : {};
  } catch {
    return {};
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function find(target: string): HTMLElement | null {
  const [css, text] = target.split('@') as [string, string | undefined];
  const all = [...document.querySelectorAll<HTMLElement>(css || '*')];
  if (text === undefined) return all[0] ?? null;
  return (
    all.find((el) => el.getAttribute('aria-label') === text || el.textContent?.trim() === text) ??
    null
  );
}

async function waitFor(target: string, timeout = 8000): Promise<HTMLElement> {
  const end = performance.now() + timeout;
  for (;;) {
    const el = find(target);
    if (el) return el;
    if (performance.now() > end) throw new Error(`scene: nothing matches ${target}`);
    await sleep(50);
  }
}

function center(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return {
    clientX: r.left + r.width / 2,
    clientY: r.top + r.height / 2,
    bubbles: true,
    composed: true,
  };
}

function press(combo: string) {
  const parts = combo.split('+');
  const key = parts.pop()!;
  const mod = /Mac|iPhone|iPad/.test(navigator.platform);
  const init: KeyboardEventInit = {
    key: key.length === 1 ? key : key[0]!.toUpperCase() + key.slice(1),
    bubbles: true,
    metaKey: parts.includes('meta') || (mod && parts.includes('mod')),
    ctrlKey: parts.includes('ctrl') || (!mod && parts.includes('mod')),
    shiftKey: parts.includes('shift'),
    altKey: parts.includes('alt'),
  };
  const target = document.activeElement ?? document.body;
  target.dispatchEvent(new KeyboardEvent('keydown', init));
  target.dispatchEvent(new KeyboardEvent('keyup', init));
}

/**
 * Only one frame on the page can hold focus, and popups close when focus leaves their document. A gallery of frames
 * would close each other's menus, so focus leaving the frame is not reported to the app (moves inside still are).
 */
export function holdPopupsOpen() {
  addEventListener('blur', (e) => e.target === window && e.stopImmediatePropagation(), true);
  document.addEventListener(
    'focusout',
    (e) => !e.relatedTarget && !document.hasFocus() && e.stopImmediatePropagation(),
    true,
  );
}

export async function runScene(spec: SceneSpec) {
  for (const step of spec.steps ?? []) {
    try {
      if (step[0] === 'wait') await sleep(step[1]);
      else if (step[0] === 'key') press(step[1]);
      else if (step[0] === 'type') {
        const el = (await waitFor(step[1])) as HTMLInputElement;
        el.focus();
        el.value = step[2];
        el.dispatchEvent(new InputEvent('input', { bubbles: true }));
      } else {
        const el = await waitFor(step[1]);
        const at = center(el);
        if (step[0] === 'focus') el.focus();
        else if (step[0] === 'hover') {
          el.dispatchEvent(new PointerEvent('pointerover', { ...at, pointerType: 'mouse' }));
          el.dispatchEvent(new PointerEvent('pointerenter', { ...at, pointerType: 'mouse' }));
          el.dispatchEvent(new MouseEvent('mouseover', at));
          el.dispatchEvent(new MouseEvent('mouseenter', at));
          el.dispatchEvent(new PointerEvent('pointermove', { ...at, pointerType: 'mouse' }));
        } else if (step[0] === 'contextmenu') {
          el.dispatchEvent(new MouseEvent('contextmenu', { ...at, button: 2 }));
        } else if (step[0] === 'shiftclick') {
          el.dispatchEvent(new MouseEvent('click', { ...at, shiftKey: true, cancelable: true }));
        } else if (step[0] === 'dblclick') {
          el.dispatchEvent(new MouseEvent('dblclick', at));
        } else {
          el.click();
        }
      }
      await sleep(120);
    } catch (e) {
      console.warn(e);
      return;
    }
  }
  document.documentElement.dataset.sceneReady = '';
}
