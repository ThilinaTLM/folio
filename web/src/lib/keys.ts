/** Key formatting shared by primitives (Kbd, Menu) and the shortcuts catalog. No app imports. */
const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** `mod+shift+k` -> `⌘⇧K` on Apple platforms, `Ctrl+Shift+K` elsewhere. */
export function displayKey(keys: string): string {
  const mac = isMac();
  const names: Record<string, string> = {
    mod: mac ? '⌘' : 'Ctrl',
    shift: mac ? '⇧' : 'Shift',
    alt: mac ? '⌥' : 'Alt',
    arrowup: '↑',
    arrowdown: '↓',
    arrowleft: '←',
    arrowright: '→',
    escape: 'Esc',
    delete: 'Del',
    backspace: mac ? '⌫' : 'Backspace',
    enter: '↵',
  };
  return keys
    .split(' ')
    .map((chord) => displayCombo(chord, mac, names))
    .join(' then ');
}

function displayCombo(keys: string, mac: boolean, names: Record<string, string>): string {
  return keys
    .split('+')
    .map(
      (k) => names[k.toLowerCase()] ?? (k.length === 1 || /^f\d+$/i.test(k) ? k.toUpperCase() : k),
    )
    .join(mac ? '' : '+');
}
