import { CSRF_HEADER, ErrorEnvelopeSchema } from '@folio/shared';
import type { ZodType } from 'zod';
import { CliError, EXIT, exitForError, redactTokens } from './errors.ts';

export interface RequestOptions {
  query?: Record<string, string | undefined>;
  json?: unknown;
  body?: Uint8Array | string;
  headers?: Record<string, string>;
  /** Statuses that are returned instead of thrown (e.g. 304). */
  allow?: number[];
}

/** A thin fetch wrapper: base URL, bearer auth, CSRF header, and error mapping to `CliError`. */
export class ApiClient {
  constructor(
    readonly baseUrl: string,
    private readonly fetchFn: typeof fetch,
    private readonly token?: string,
    private readonly secrets: string[] = [],
  ) {}

  async request(method: string, path: string, opts: RequestOptions = {}): Promise<Response> {
    const url = new URL(this.baseUrl + path);
    for (const [k, v] of Object.entries(opts.query ?? {}))
      if (v !== undefined) url.searchParams.set(k, v);
    const headers: Record<string, string> = { [CSRF_HEADER]: 'cli', ...opts.headers };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    let body: RequestInit['body'];
    if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.json);
    } else if (opts.body !== undefined) {
      body = typeof opts.body === 'string' ? opts.body : (opts.body as Uint8Array<ArrayBuffer>);
    }
    let res: Response;
    try {
      res = await this.fetchFn(url, { method, headers, body });
    } catch (e) {
      const msg =
        e instanceof Error ? (e.cause instanceof Error ? e.cause.message : e.message) : String(e);
      throw new CliError(
        EXIT.server,
        'network',
        redactTokens(`Cannot reach ${this.baseUrl}: ${msg}`, this.secrets),
      );
    }
    if (res.ok || opts.allow?.includes(res.status)) return res;
    throw await this.errorFrom(res);
  }

  async errorFrom(res: Response): Promise<CliError> {
    const text = await res.text().catch(() => '');
    let envelope: ReturnType<typeof ErrorEnvelopeSchema.safeParse> | undefined;
    try {
      envelope = ErrorEnvelopeSchema.safeParse(JSON.parse(text));
    } catch {
      envelope = undefined;
    }
    if (envelope?.success) {
      const { code, message, details } = envelope.data.error;
      return new CliError(
        exitForError(code, res.status),
        code,
        redactTokens(message, this.secrets),
        details,
      );
    }
    let message = `HTTP ${res.status}${res.statusText ? ' ' + res.statusText : ''}`;
    if (res.status === 404 || res.status === 401)
      message +=
        ' (no Folio error body: the server may be older than this CLI, or the URL is wrong)';
    return new CliError(exitForError(undefined, res.status), `http_${res.status}`, message);
  }

  async json<T>(
    schema: ZodType<T>,
    method: string,
    path: string,
    opts?: RequestOptions,
  ): Promise<T> {
    const res = await this.request(method, path, opts);
    const data: unknown = await res.json().catch(() => undefined);
    const parsed = schema.safeParse(data);
    if (!parsed.success)
      throw new CliError(
        EXIT.server,
        'bad_response',
        `Unexpected response from ${method} ${path.split('?')[0]?.replace(/fols_[^/]+/, 'fols_…')}: ${parsed.error.issues[0]?.message ?? 'invalid'} (server may be older than this CLI)`,
      );
    return parsed.data;
  }

  async bytes(method: string, path: string, opts?: RequestOptions): Promise<Uint8Array> {
    const res = await this.request(method, path, opts);
    return new Uint8Array(await res.arrayBuffer());
  }

  async none(method: string, path: string, opts?: RequestOptions): Promise<void> {
    await this.request(method, path, opts);
  }
}
