declare const __FOLIO_VERSION__: string | undefined;
declare const __FOLIO_SHA__: string | undefined;
declare const __FOLIO_REPO__: string | undefined;

export const VERSION = typeof __FOLIO_VERSION__ === 'string' ? __FOLIO_VERSION__ : '0.0.0-dev';
export const GIT_SHA = typeof __FOLIO_SHA__ === 'string' ? __FOLIO_SHA__ : 'unknown';
/** GitHub `owner/name` that publishes the `cli-v*` releases; injected at build from `git remote get-url origin`. */
export const DEFAULT_REPO =
  typeof __FOLIO_REPO__ === 'string' && __FOLIO_REPO__ ? __FOLIO_REPO__ : 'ThilinaTLM/folio';
export const versionLine = () => `folio ${VERSION} (${GIT_SHA})`;
