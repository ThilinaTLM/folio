/**
 * The HTTP client. Every call sends the CSRF header and the session cookie, parses the error envelope into
 * `ApiError`, and reports a `401` through `onUnauthorized` (the session clears its caches and goes to /login).
 * Responses are not validated field by field: `@folio/shared` types describe the JSON, the server is trusted.
 */
import { CSRF_HEADER, TREE_REV_HEADER, ERROR_STATUS, type ErrorCode } from '@folio/shared';

/** `last_admin` is in shared/errors.ts once the server contract lands; listed here so the client compiles either way. */
export type ApiErrorCode = ErrorCode | 'last_admin' | 'network' | 'aborted' | 'unknown';

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;
  /** True when the client refused the write itself, without asking the server. */
  readonly local: boolean;
  constructor(
    code: ApiErrorCode,
    message: string,
    opts: { status?: number; details?: Record<string, unknown>; local?: boolean } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = opts.status ?? (code in ERROR_STATUS ? ERROR_STATUS[code as ErrorCode] : 0);
    this.details = opts.details;
    this.local = opts.local ?? false;
  }
}

/** Short label for a toast title, per error code. */
export function errorTitle(e: unknown): string {
  if (!(e instanceof ApiError)) return 'Something went wrong';
  switch (e.code) {
    case 'name_conflict':
      return 'Name already taken';
    case 'not_found':
      return 'Not found';
    case 'cycle':
      return 'Cannot move a folder into itself';
    case 'file_too_large':
    case 'bundle_too_large':
      return 'File too large';
    case 'network':
      return 'You are offline';
    case 'forbidden':
    case 'csrf':
      return 'Not allowed';
    case 'rate_limited':
      return 'Too many requests';
    case 'last_admin':
      return 'Cannot remove the last admin';
    case 'invalid_name':
      return 'Invalid name';
    case 'kind_mismatch':
      return 'Extension does not match the file type';
    default:
      return 'Something went wrong';
  }
}

/**
 * Answers requests in place of the network. Only the design showcase installs one (lib/design/showcase), so its
 * frames run the real app on fixture data and can never read or write a real account.
 */
export type FixtureServer = (
  method: string,
  path: string,
  init: { query?: RequestOptions['query']; json?: unknown },
) => Promise<Response>;
let fixtures: FixtureServer | null = null;
export function useFixtureServer(server: FixtureServer) {
  fixtures = server;
}

let unauthorizedHandler: (() => void) | null = null;
export function onUnauthorized(fn: () => void) {
  unauthorizedHandler = fn;
}

export interface RequestOptions {
  method?: string;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** JSON body (object) or a raw body (Blob, string, ArrayBuffer...). */
  json?: unknown;
  body?: BodyInit | null;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Do not treat a 401 as "session expired" (login, public share). */
  anonymous?: boolean;
}

export interface ApiResponse<T> {
  data: T;
  /** `Folio-Tree-Rev` when the response carried it. */
  rev: number | null;
  status: number;
  headers: Headers;
}

export function url(path: string, query?: RequestOptions['query']): string {
  if (!query) return path;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(query))
    if (v !== undefined && v !== null) q.set(k, String(v));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

function parseRev(h: Headers): number | null {
  const v = h.get(TREE_REV_HEADER);
  const n = v === null ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
}

async function toError(res: Response, anonymous?: boolean): Promise<ApiError> {
  let code: ApiErrorCode = 'unknown';
  let message = res.statusText || `HTTP ${res.status}`;
  let details: Record<string, unknown> | undefined;
  try {
    const body = await res.json();
    if (body?.error) {
      code = body.error.code ?? 'unknown';
      message = body.error.message ?? message;
      details = body.error.details;
    }
  } catch {
    /* not JSON */
  }
  if (res.status === 401 && !anonymous) unauthorizedHandler?.();
  return new ApiError(code, message, { status: res.status, details });
}

export async function request<T = unknown>(
  path: string,
  opts: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = { [CSRF_HEADER]: 'web', ...opts.headers };
  let body = opts.body ?? undefined;
  if (opts.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.json);
  }
  let res: Response;
  try {
    res = fixtures
      ? await fixtures(opts.method ?? 'GET', path, { query: opts.query, json: opts.json })
      : await fetch(url(path, opts.query), {
          method: opts.method ?? 'GET',
          headers,
          body,
          credentials: 'include',
          signal: opts.signal,
        });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new ApiError('aborted', 'Request cancelled');
    throw new ApiError('network', 'Network error');
  }
  if (!res.ok && res.status !== 304) throw await toError(res, opts.anonymous);
  let data: unknown = undefined;
  if (
    res.status !== 204 &&
    res.status !== 304 &&
    (res.headers.get('content-type') ?? '').includes('json')
  )
    data = await res.json();
  return { data: data as T, rev: parseRev(res.headers), status: res.status, headers: res.headers };
}

/** A Response for raw content (the caller reads it as text or a blob); errors are parsed like `request`. */
export async function requestRaw(path: string, opts: RequestOptions = {}): Promise<Response> {
  const headers: Record<string, string> = { [CSRF_HEADER]: 'web', ...opts.headers };
  let res: Response;
  try {
    res = fixtures
      ? await fixtures(opts.method ?? 'GET', path, { query: opts.query })
      : await fetch(url(path, opts.query), {
          method: opts.method ?? 'GET',
          headers,
          credentials: 'include',
          signal: opts.signal,
        });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new ApiError('aborted', 'Request cancelled');
    throw new ApiError('network', 'Network error');
  }
  if (!res.ok && res.status !== 304) throw await toError(res, opts.anonymous);
  return res;
}

export interface UploadOptions extends Omit<RequestOptions, 'json'> {
  onProgress?: (loaded: number, total: number) => void;
}

/** A request with a body and upload progress (fetch cannot report it). JSON response. */
export function upload<T = unknown>(
  path: string,
  body: XMLHttpRequestBodyInit,
  opts: UploadOptions = {},
): Promise<ApiResponse<T>> {
  if (fixtures)
    return fixtures(opts.method ?? 'PUT', path, { query: opts.query }).then(async (res) => {
      if (!res.ok) throw await toError(res, opts.anonymous);
      return { data: (await res.json()) as T, rev: null, status: res.status, headers: res.headers };
    });
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(opts.method ?? 'PUT', url(path, opts.query));
    xhr.withCredentials = true;
    xhr.setRequestHeader(CSRF_HEADER, 'web');
    for (const [k, v] of Object.entries(opts.headers ?? {})) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && opts.onProgress?.(e.loaded, e.total);
    xhr.onerror = () => reject(new ApiError('network', 'Network error'));
    xhr.onabort = () => reject(new ApiError('aborted', 'Upload cancelled'));
    xhr.onload = () => {
      const headers = new Headers();
      for (const line of xhr.getAllResponseHeaders().trim().split(/\r?\n/)) {
        const i = line.indexOf(':');
        if (i > 0) headers.append(line.slice(0, i).trim(), line.slice(i + 1).trim());
      }
      let data: unknown;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : undefined;
      } catch {
        data = undefined;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        opts.onProgress?.(1, 1);
        resolve({ data: data as T, rev: parseRev(headers), status: xhr.status, headers });
        return;
      }
      const env = (
        data as
          | { error?: { code?: ApiErrorCode; message?: string; details?: Record<string, unknown> } }
          | undefined
      )?.error;
      if (xhr.status === 401 && !opts.anonymous) unauthorizedHandler?.();
      reject(
        new ApiError(env?.code ?? 'unknown', env?.message ?? `HTTP ${xhr.status}`, {
          status: xhr.status,
          details: env?.details,
        }),
      );
    };
    opts.signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(body);
  });
}
