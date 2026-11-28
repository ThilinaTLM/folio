/** True when the app is currently drawn dark (explicit scheme first, then the OS). */
export function isDark(): boolean {
  if (typeof document === 'undefined') return false;
  const s = document.documentElement.style.colorScheme;
  return s ? s === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
}
