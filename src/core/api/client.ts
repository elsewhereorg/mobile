/**
 * Typed HTTP client for the Django REST API (`/api/v1/...`).
 * Auth is injected (token provider + refresh hook) so this module holds no auth state.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    /** Parsed DRF error body, e.g. `{ "detail": "..." }` or field errors. */
    readonly body: unknown,
  ) {
    super(ApiError.describe(status, path, body));
    this.name = 'ApiError';
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }

  /** 408/429/5xx and network failures are worth retrying; other 4xx are not. */
  get isRetryable(): boolean {
    return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500;
  }

  /** First human-readable message: `detail`, or the first field error. */
  private static describe(status: number, path: string, body: unknown): string {
    if (body && typeof body === 'object') {
      if ('detail' in body && typeof body.detail === 'string') return body.detail;
      for (const [field, value] of Object.entries(body)) {
        const first = Array.isArray(value) ? value[0] : value;
        if (typeof first === 'string') return field === 'non_field_errors' ? first : `${field}: ${first}`;
      }
    }
    return status === 0 ? `Network request to ${path} failed` : `Request to ${path} failed with ${status}`;
  }
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  query?: Record<string, string | number | boolean | undefined>;
  /** JSON-serializable value, or FormData for multipart uploads. */
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Internal: set on the retry after a token refresh. */
  isRetry?: boolean;
  /** Don't refresh the session and retry on 401, e.g. for a request made with an explicit, older credential. */
  skipAuthRefresh?: boolean;
}

export interface ApiClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  /** Called once on a 401 for an authenticated request; resolve true if a new token is available. */
  onUnauthorized?: () => Promise<boolean>;
  /** Sent with every request (e.g. Referer/Origin for Django's CSRF checks). */
  defaultHeaders?: Record<string, string>;
  fetchImpl?: FetchLike;
  /**
   * Turns a picked file into a FormData value the platform's fetch can send. Defaults to
   * React Native's `{ uri, name, type }` shape; Expo's native fetch needs real bytes instead
   * (see `core/api/file-part.ts`).
   */
  filePart?: (file: UploadFile) => unknown | Promise<unknown>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** A file picked on device, in React Native's FormData shape. */
export interface UploadFile {
  uri: string;
  name: string;
  type: string;
}

/**
 * A backend primary key for use in a URL path. IDs can arrive from deep links
 * (`elsewheremobile://chat/<id>`), so anything but digits is rejected rather than
 * interpolated, which would let a crafted link aim requests at other endpoints.
 */
export function pathId(value: string | number): string {
  const s = String(value);
  if (!/^\d+$/.test(s)) throw new ApiError(400, 'invalid-id', { detail: 'That link is not valid.' });
  return s;
}

/** Relative API paths must not contain dot segments, queries, fragments or backslashes. */
function assertSafePath(path: string): void {
  if (/[?#\\]/.test(path) || path.split('/').some((seg) => seg === '.' || seg === '..' || /%2e|%2f/i.test(seg))) {
    throw new ApiError(400, 'invalid-path', { detail: 'That link is not valid.' });
  }
}

const isFormData = (value: unknown): value is FormData =>
  typeof FormData !== 'undefined' && value instanceof FormData;

export class ApiClient {
  readonly baseUrl: string;
  private readonly getAccessToken: NonNullable<ApiClientOptions['getAccessToken']>;
  private readonly onUnauthorized: ApiClientOptions['onUnauthorized'];
  private readonly defaultHeaders: Record<string, string>;
  private readonly fetchImpl: FetchLike;
  private readonly filePart: NonNullable<ApiClientOptions['filePart']>;

  constructor(options: ApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.getAccessToken = options.getAccessToken ?? (() => null);
    this.onUnauthorized = options.onUnauthorized;
    this.defaultHeaders = options.defaultHeaders ?? {};
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.filePart = options.filePart ?? ((file) => file);
  }

  /** `path` is relative to /api/v1, e.g. `posts/feed/`. Absolute URLs (DRF `next` links) pass through. */
  url(path: string, query?: RequestOptions['query']): string {
    const absolute = /^https?:\/\//.test(path);
    if (absolute) {
      // Only follow absolute URLs (DRF `next` links) on our own backend.
      if (!path.startsWith(`${this.baseUrl}/`)) throw new ApiError(400, 'invalid-path', { detail: 'Unexpected link.' });
    } else {
      assertSafePath(path);
    }
    const base = absolute ? path : `${this.baseUrl}/api/v1/${path.replace(/^\/+/, '')}`;
    if (!query) return base;
    const params = Object.entries(query)
      .filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined && entry[1] !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    if (params.length === 0) return base;
    return `${base}${base.includes('?') ? '&' : '?'}${params.join('&')}`;
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', query, body, signal } = options;
    const headers: Record<string, string> = { Accept: 'application/json', ...this.defaultHeaders, ...options.headers };
    // An explicit Authorization header (a specific, possibly older credential) wins over the current session's.
    const explicitAuth = Object.keys(options.headers ?? {}).some((k) => k.toLowerCase() === 'authorization');
    const token = explicitAuth ? null : await this.getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const multipart = isFormData(body);
    if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';

    const url = this.url(path, query);
    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        method,
        headers,
        body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
        signal,
        credentials: 'include',
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new ApiError(0, path, null);
    }

    if (res.status === 401 && token && !options.isRetry && !options.skipAuthRefresh && this.onUnauthorized) {
      if (await this.onUnauthorized()) return this.request<T>(path, { ...options, isRetry: true });
    }

    if (res.status === 204) return undefined as T;
    const text = await res.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    if (!res.ok) throw new ApiError(res.status, path, parsed);
    return parsed as T;
  }

  get<T>(path: string, query?: RequestOptions['query'], signal?: AbortSignal): Promise<T> {
    return this.request<T>(path, { query, signal });
  }

  post<T>(path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
    return this.request<T>(path, { method: 'POST', body: body ?? {}, headers });
  }

  patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, { method: 'PATCH', body });
  }

  delete<T = void>(path: string): Promise<T> {
    return this.request<T>(path, { method: 'DELETE' });
  }

  /** Multipart POST/PATCH: plain fields plus files (`{ uri, name, type }` on native). */
  async upload<T>(
    path: string,
    fields: Record<string, string | number | boolean | null | undefined>,
    files: Record<string, UploadFile | null | undefined>,
    method: 'POST' | 'PATCH' = 'POST',
  ): Promise<T> {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) form.append(k, String(v));
    for (const [k, file] of Object.entries(files)) {
      if (!file) continue;
      const part = await this.filePart(file);
      // A filename argument is only valid with a Blob; other part shapes carry their own `name`.
      if (typeof Blob !== 'undefined' && part instanceof Blob) form.append(k, part, file.name);
      else form.append(k, part as Blob);
    }
    return this.request<T>(path, { method, body: form });
  }
}
