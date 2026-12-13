import createClient from 'openapi-fetch';
import type { Locale } from '../lib/locale';
import { ApiError, apiErrorFrom, errorCode } from './errors';
import type { paths } from './generated/openapi';

/** Why the API ended the session: "please sign in again", signed out everywhere, or suspended. */
export type SessionEnd = 'signInAgain' | 'revoked' | 'suspended';

/** What the wrapper needs from the signed-in session. Tokens stay in the Firebase SDK: they are read per call. */
export interface SessionHooks {
  /** The current ID token (the SDK refreshes it before expiry), or null when signed out. */
  idToken(): Promise<string | null>;
  /** A forced refresh: null when Firebase refuses it (the session ends); throws when it could not be done. */
  refreshIdToken(): Promise<string | null>;
  /** The App Check token, or null when App Check is off. A failure here never stops the call. */
  appCheckToken?(): Promise<string | null>;
  onSessionEnd?(end: SessionEnd): void;
  /** 426 UPGRADE_REQUIRED: this build is too old. */
  onUpgradeRequired?(): void;
  /** 403 VERIFICATION_REQUIRED or ROLE_NOT_APPROVED: the role needs its verification first (W4). */
  onVerificationRequired?(): void;
}

export interface ApiClientOptions {
  /** The browser-facing API base URL, ending in /api/v1. */
  baseUrl: string;
  locale: Locale;
  buildId: string;
  fetch?: (request: Request) => Promise<Response>;
  session?: SessionHooks;
  /** 30 s for API calls (architecture 128.2). */
  timeoutMs?: number;
  /** Waits before each retry of a GET after a network error or a 503. */
  retryDelaysMs?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
}

const ENDS: Record<string, SessionEnd> = {
  '401 SESSION_REVOKED': 'revoked',
  '403 ACCOUNT_SUSPENDED': 'suspended',
  '401 UNAUTHENTICATED': 'signInAgain',
  '401 TOKEN_EXPIRED': 'signInAgain',
};

/** One Idempotency-Key per user intent: create it when the user acts and reuse it when the same intent is retried. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

async function bodyCode(response: Response) {
  if (![401, 403, 426].includes(response.status)) return undefined;
  return errorCode(await response.clone().json().catch(() => undefined));
}

/**
 * The fetch behind every API call: the headers of architecture 125.2, a timeout, GET-only retries, one forced
 * token refresh on 401 TOKEN_EXPIRED shared by every request that fails meanwhile (single flight) with one replay
 * per request, and the session hooks for the answers that end the session. The error still reaches the caller.
 */
export function createApiFetch({
  locale,
  buildId,
  fetch = (request) => globalThis.fetch(request),
  session,
  timeoutMs = 30_000,
  retryDelaysMs = [500, 1500],
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: Omit<ApiClientOptions, 'baseUrl'>) {
  let refreshing: Promise<string | null> | undefined;
  const refreshOnce = () =>
    (refreshing ??= session!.refreshIdToken().finally(() => {
      refreshing = undefined;
    }));

  async function send(template: Request, token: string | null): Promise<Response> {
    const request = template.clone();
    const headers = new Headers(request.headers);
    headers.set('Accept-Language', locale);
    headers.set('X-Client', `web/${buildId}`);
    headers.set('X-Request-ID', crypto.randomUUID());
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const appCheck = await session?.appCheckToken?.().catch(() => null);
    if (appCheck) headers.set('X-Firebase-AppCheck', appCheck);
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)]);
    const body = request.body ? await request.arrayBuffer() : undefined;
    try {
      return await fetch(new Request(request.url, { method: request.method, headers, body, signal }));
    } catch (error) {
      if (signal.aborted && (signal.reason as Error | undefined)?.name === 'TimeoutError') {
        throw new ApiError('timeout', 0);
      }
      if (request.signal.aborted) throw error;
      throw new ApiError('network', 0);
    }
  }

  /** GET: retried after a network error or a 503. Other methods are never retried by the wrapper. */
  async function sendWithRetry(template: Request, token: string | null): Promise<Response> {
    const retries = template.method === 'GET' ? retryDelaysMs : [];
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await send(template, token);
        if (response.status !== 503 || attempt >= retries.length) return response;
      } catch (error) {
        if (!(error instanceof ApiError) || error.kind !== 'network' || attempt >= retries.length) throw error;
      }
      await sleep(retries[attempt]!);
    }
  }

  return async function apiFetch(request: Request): Promise<Response> {
    if (request.method === 'POST' && !request.headers.get('Idempotency-Key')) {
      throw new Error('POST without an Idempotency-Key: create one per user intent with newIdempotencyKey()');
    }
    const token = (await session?.idToken()) ?? null;
    let response = await sendWithRetry(request, token);
    let code = await bodyCode(response);

    if (token && session && response.status === 401 && code === 'TOKEN_EXPIRED') {
      let fresh: string | null;
      try {
        fresh = await refreshOnce();
      } catch {
        // The refresh could not be done (offline): this request fails, the session stays.
        return response;
      }
      if (fresh === null) {
        session.onSessionEnd?.('signInAgain');
        return response;
      }
      response = await sendWithRetry(request, fresh);
      code = await bodyCode(response);
    }

    if (response.status === 426) session?.onUpgradeRequired?.();
    if (response.status === 403 && (code === 'VERIFICATION_REQUIRED' || code === 'ROLE_NOT_APPROVED')) session?.onVerificationRequired?.();
    const end = ENDS[`${response.status} ${code}`];
    if (token && end) session?.onSessionEnd?.(end);
    return response;
  };
}

/** Typed /api/v1 client for the browser. Server-rendered public pages use the renderer identity instead (W3). */
export function createApiClient({ baseUrl, ...options }: ApiClientOptions) {
  return createClient<paths>({ baseUrl, fetch: createApiFetch(options) });
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** The data of a successful call; otherwise throws the typed ApiError of the response. */
export async function call<T>(result: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await result;
  if (response.ok) return data as T;
  throw apiErrorFrom(response.status, response.headers, error);
}
