import { createColorScheme, createLocalStorage, createPreference } from '@ui-sdk/core';

/**
 * App color scheme. `global: true` puts `data-color-scheme="system|light|dark"` on <html>;
 * tokens.css maps it to the CSS `color-scheme` property. This app is a client-only SPA
 * (ssr = false), so a module-level instance is safe.
 */
export const colorScheme = createColorScheme({
  storage: createLocalStorage('folio-color-scheme'),
  global: true,
});

/** Folder listing layout, saved per browser. Applied as `data-view` on the <Preferences> element. */
export const viewPreference = createPreference({
  values: ['grid', 'list'],
  defaultValue: 'grid',
  attribute: 'data-view',
  storage: createLocalStorage('folio-view'),
});
