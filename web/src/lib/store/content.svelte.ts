/** Reactive access to file content for components. */
import { loadBlob, type Source } from './content.ts';
import type { SignedUrl } from './rawurl.ts';
import { RawUrlSigner } from './rawurl.ts';
import { ApiError } from './api.ts';
import { store } from './store.svelte.ts';

export interface ContentFile {
  id: string;
  hash: string;
  kind?: string;
}

export interface TextState {
  readonly text: string | undefined;
  readonly loading: boolean;
  readonly error: ApiError | null;
  reload(): void;
}

/**
 * The file's text, loaded when the file (id or hash) changes. Call during component initialisation.
 * `source` defaults to the signed-in API; public pages pass the share's.
 */
export function useText(
  getFile: () => ContentFile | undefined,
  getSource: (id: string) => Source = (id) => ({ base: `/api/files/${id}` }),
  idle: () => Promise<void> = () => store.whenIdle(),
): TextState {
  let text = $state<string | undefined>(undefined);
  let loading = $state(false);
  let error = $state<ApiError | null>(null);
  let nonce = $state(0);
  // Keyed by id and hash only: a new object for the same file (a tree refresh) must not reload it.
  const key = $derived.by(() => {
    const f = getFile();
    return f ? `${f.id}\n${f.hash}` : '';
  });
  $effect(() => {
    const k = key;
    void nonce;
    if (!k) {
      text = undefined;
      return;
    }
    const [id, hash] = k.split('\n') as [string, string];
    let live = true;
    loading = true;
    error = null;
    (async () => {
      // A file that is only pending has no content on the server yet: wait for its create to land.
      if (!hash) await idle();
      const blob = await loadBlob(getSource(id), id, hash || undefined);
      const t = await blob.text();
      if (live) text = t;
    })()
      .catch(
        (e) => live && (error = e instanceof ApiError ? e : new ApiError('unknown', String(e))),
      )
      .finally(() => live && (loading = false));
    return () => {
      live = false;
    };
  });
  return {
    get text() {
      return text;
    },
    get loading() {
      return loading;
    },
    get error() {
      return error;
    },
    reload: () => nonce++,
  };
}

export interface UrlState {
  readonly url: string | undefined;
  readonly error: ApiError | null;
  /** Mint a new URL now (after a load error); at most once every few seconds. */
  refresh(): void;
}

/**
 * A short-lived signed URL on the user-content origin for a file (HTML in a sandboxed iframe, images, PDF, video).
 * Minted when the file (id or hash) changes and kept usable while the component lives: see `RawUrlSigner`.
 * `mint` is `store.rawUrl` or a public model's.
 */
export function useRawUrl(
  getFile: () => ContentFile | undefined,
  mint: (id: string, fresh?: boolean) => Promise<SignedUrl> = (id, fresh) =>
    store.rawUrl(id, fresh),
  enabled: () => boolean = () => true,
): UrlState {
  let url = $state<string | undefined>(undefined);
  let error = $state<ApiError | null>(null);
  let signer: RawUrlSigner | undefined;
  const key = $derived.by(() => {
    const f = getFile();
    return f && enabled() ? `${f.id}\n${f.hash}` : '';
  });
  $effect(() => {
    const k = key;
    if (!k) {
      url = undefined;
      return;
    }
    const id = k.split('\n')[0]!;
    error = null;
    const s = (signer = new RawUrlSigner((fresh) => mint(id, fresh), {
      url: (u) => (url = u),
      error: (e) =>
        (error = e ? (e instanceof ApiError ? e : new ApiError('unknown', String(e))) : null),
    }));
    s.start();
    return () => {
      s.stop();
      if (signer === s) signer = undefined;
    };
  });
  return {
    get url() {
      return url;
    },
    get error() {
      return error;
    },
    refresh: () => signer?.refresh(),
  };
}
