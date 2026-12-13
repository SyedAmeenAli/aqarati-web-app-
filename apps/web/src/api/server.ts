import 'server-only';
import { notFound } from 'next/navigation';
import type { Locale } from '../lib/locale';
import type { components, paths } from './generated/openapi';

// The renderer client (architecture 125.3): server components read public data from the API as the renderer
// principal, never as a user. GET only, on an allow-list of public and renderer operations; the token is a Google
// OIDC ID token of the web service account from the Cloud Run metadata server (no key, no secret), or
// "Bearer renderer-local" in development (the API's WEB_RENDERER_AUTH_MODE=none). It never reads the visitor's
// cookies or headers and never forwards a token. Pages use it through feature modules, not directly.

/** The public GET operations the renderer may call. Sponsored banners (/ads) are never rendered on the server. */
export const RENDERER_PATHS = [
  '/properties',
  '/properties/{property_id}',
  '/aqarati-brokers',
  '/aqarati-brokers/{broker_id}',
  '/professionals',
  '/professionals/{professional_id}',
  '/professionals/{professional_id}/projects',
  '/professionals/{professional_id}/reviews',
  '/professionals/{professional_id}/portfolio',
  '/projects/{project_id}',
  '/projects/{project_id}/units',
  '/maintenance/categories',
  '/maintenance/providers',
  '/maintenance/providers/{provider_id}',
  '/maintenance/providers/{provider_id}/reviews',
  '/sellers/{grant_id}/reviews',
  '/reference/locations',
  '/reference/professional-services',
  '/search',
  '/public/sitemap',
] as const satisfies readonly (keyof paths)[];

export type RendererPath = (typeof RENDERER_PATHS)[number];

type Get<P extends RendererPath> = paths[P] extends { get: infer Op } ? Op : never;
type Parameters<P extends RendererPath> = Get<P> extends { parameters: infer X } ? X : never;
type Query<P extends RendererPath> = Parameters<P> extends { query?: infer Q } ? Q : never;
type PathParams<P extends RendererPath> = Parameters<P> extends { path: infer X } ? X : never;
type Ok<P extends RendererPath> = Get<P> extends { responses: { 200: { content: { 'application/json': infer B } } } } ? B : never;

export type GetInit<P extends RendererPath> = { locale: Locale; query?: Query<P> } & (PathParams<P> extends Record<string, never> | undefined
  ? { params?: never }
  : { params: PathParams<P> });

type ErrorDetail = components['schemas']['ErrorDetail'];

/** A GET that may answer 404: the body, or the 404's details (the listing detail gate reads status=expired). */
export type Lookup<B> = { found: true; body: B } | { found: false; details: ErrorDetail[] };

export interface RendererClient {
  /** The JSON body; a 404 shows the not-found page (notFound()), any other failure throws a RendererError. */
  get<P extends RendererPath>(path: P, init: GetInit<P>): Promise<Ok<P>>;
  /**
   * As get, but a 404 (or a malformed path parameter) is returned with its details instead of thrown. timeoutMs
   * (at most RENDERER_TIMEOUT_MS) gives up sooner, for a caller that can go on without the answer.
   */
  lookup<P extends RendererPath>(path: P, init: GetInit<P>, options?: { timeoutMs?: number }): Promise<Lookup<Ok<P>>>;
}

export const RENDERER_TIMEOUT_MS = 30_000;
/** A token is renewed this long before it expires. */
export const TOKEN_EARLY_RENEW_SECONDS = 300;
const METADATA_TIMEOUT_MS = 5_000;
const METADATA_IDENTITY = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity';
const LOCAL_TOKEN = 'renderer-local';
const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;
/** Ids and slugs: never empty, never a dot segment or a slash, so a value from a URL cannot reach another route. */
const PATH_PARAM = /^[A-Za-z0-9_-]{1,128}$/;

/** A failed renderer call (not a 404): the page shows the error page with this request id. */
export class RendererError extends Error {
  readonly status: number | null;
  readonly requestId: string;
  /** Next.js passes the digest, not the message, to the error page in production. */
  readonly digest: string;

  constructor({ status, requestId, path }: { status: number | null; requestId: string; path: string }) {
    super(`renderer GET ${path} failed${status === null ? '' : ` with ${status}`}`);
    this.name = 'RendererError';
    this.status = status;
    this.requestId = requestId;
    this.digest = `renderer:${requestId}`;
  }
}

export interface RendererConfig {
  /** API_INTERNAL_URL + /api/v1 */
  baseUrl: string;
  /** The OIDC audience: API_INTERNAL_URL (the API's WEB_RENDERER_AUDIENCE). */
  audience: string;
  appEnv: string;
  buildId: string;
}

type Env = Record<string, string | undefined>;

/**
 * The renderer settings, or null when API_INTERNAL_URL is not set or is not a plain origin (https, or http in
 * development only); rendererClientFor turns the second case into the error page. The value is never logged. Without APP_ENV a
 * production server (NODE_ENV=production) is never treated as development: no http, no local token.
 */
export function rendererConfig(env: Env = process.env): RendererConfig | null {
  const value = env.API_INTERNAL_URL;
  if (!value) return null;
  const appEnv = env.APP_ENV || (env.NODE_ENV === 'production' ? 'production' : 'development');
  const origin = value.replace(/\/$/, '');
  const scheme = appEnv === 'development' ? 'https?' : 'https';
  if (!new RegExp(`^${scheme}://[a-z0-9.-]+(:[0-9]+)?$`).test(origin)) {
    console.warn('web config: API_INTERNAL_URL is not a plain https origin; public pages show the error page');
    return null;
  }
  return { baseUrl: `${origin}/api/v1`, audience: origin, appEnv, buildId: env.BUILD_ID || 'local' };
}

/** exp (seconds) of a JWT, read without checking the signature (the API checks it), or null. */
function expiry(token: string): number | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const exp = (JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: unknown }).exp;
    return typeof exp === 'number' && Number.isFinite(exp) ? exp : null;
  } catch {
    return null;
  }
}

/** fetch with an abort after timeoutMs (a timer, so tests can drive it). */
async function timedFetch(fetchImpl: typeof fetch, url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function createRendererClient({
  config,
  fetch: fetchImpl = fetch,
  now = Date.now,
}: {
  config: RendererConfig;
  fetch?: typeof fetch;
  now?: () => number;
}): RendererClient {
  let cached: { token: string; renewAt: number } | null = null;
  let pending: Promise<string> | null = null;

  async function fetchToken(): Promise<string> {
    const url = `${METADATA_IDENTITY}?audience=${encodeURIComponent(config.audience)}`;
    const response = await timedFetch(fetchImpl, url, { headers: { 'Metadata-Flavor': 'Google' }, cache: 'no-store' }, METADATA_TIMEOUT_MS);
    if (!response.ok) throw new Error(`metadata server answered ${response.status}`);
    const token = (await response.text()).trim();
    const exp = expiry(token);
    if (exp === null) throw new Error('metadata server sent no usable token');
    cached = { token, renewAt: (exp - TOKEN_EARLY_RENEW_SECONDS) * 1000 };
    return token;
  }

  async function token(): Promise<string> {
    if (config.appEnv === 'development') return LOCAL_TOKEN;
    if (cached && now() < cached.renewAt) return cached.token;
    // Parallel renders share one metadata request.
    pending ??= fetchToken().finally(() => {
      pending = null;
    });
    return pending;
  }

  async function request(path: RendererPath, init: GetInit<RendererPath>, timeoutMs = RENDERER_TIMEOUT_MS): Promise<Lookup<unknown>> {
    if (!(RENDERER_PATHS as readonly string[]).includes(path)) throw new Error(`${path} is not a renderer operation`);
    const requestId = crypto.randomUUID();
    const fail = (status: number | null, apiRequestId?: unknown): never => {
      const id = typeof apiRequestId === 'string' && REQUEST_ID.test(apiRequestId) ? apiRequestId : requestId;
      // The path template only: never query values or path parameters.
      console.error(JSON.stringify({ severity: 'ERROR', message: 'renderer call failed', path, status, request_id: id }));
      throw new RendererError({ status, requestId: id, path });
    };

    const params = (init as { params?: Record<string, string | number> }).params ?? {};
    const values = [...path.matchAll(/\{([a-z_]+)\}/g)].map(([, name]) => String(params[name!] ?? ''));
    // A malformed id or slug (from a visitor's URL) names no public item.
    if (!values.every((value) => PATH_PARAM.test(value))) return { found: false, details: [] };
    let index = 0;
    const resolved = path.replace(/\{[a-z_]+\}/g, () => values[index++]!);
    const search = new URLSearchParams();
    for (const [name, value] of Object.entries((init.query ?? {}) as Record<string, unknown>)) {
      if (value === undefined || value === null) continue;
      for (const item of Array.isArray(value) ? value : [value]) search.append(name, String(item));
    }
    const query = search.size > 0 ? `?${search}` : '';

    let bearer: string;
    try {
      bearer = await token();
    } catch {
      return fail(null);
    }
    let response: Response;
    try {
      response = await timedFetch(
        fetchImpl,
        `${config.baseUrl}${resolved}${query}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${bearer}`,
            Accept: 'application/json',
            'Accept-Language': init.locale,
            'X-Request-ID': requestId,
            'X-Client': `web/${config.buildId}`,
          },
          credentials: 'omit',
          redirect: 'error',
          // The page and the CDN do the caching; Next.js's data cache would key on the request id.
          cache: 'no-store',
        },
        Math.min(timeoutMs, RENDERER_TIMEOUT_MS),
      );
    } catch {
      return fail(null);
    }
    const body: unknown = await response.json().catch(() => undefined);
    if (response.status === 404) {
      const details = (body as { error?: { details?: unknown } } | undefined)?.error?.details;
      return { found: false, details: Array.isArray(details) ? details.filter(isErrorDetail) : [] };
    }
    if (!response.ok || body === undefined) {
      return fail(response.status, (body as { error?: { request_id?: unknown } } | undefined)?.error?.request_id);
    }
    return { found: true, body };
  }

  return {
    async get(path, init) {
      const result = await request(path, init as GetInit<RendererPath>);
      if (!result.found) notFound();
      return result.body as never;
    },
    async lookup(path, init, options) {
      return (await request(path, init as GetInit<RendererPath>, options?.timeoutMs)) as never;
    },
  };
}

function isErrorDetail(value: unknown): value is ErrorDetail {
  const detail = value as { field?: unknown; code?: unknown } | null;
  return typeof detail?.field === 'string' && typeof detail.code === 'string';
}

/**
 * The renderer client for these settings: null when API_INTERNAL_URL is not set; when it is set but not valid, a
 * client whose every call fails (the error page), as for an API that is down.
 */
export function rendererClientFor(env: Env = process.env): RendererClient | null {
  if (!env.API_INTERNAL_URL) return null;
  const config = rendererConfig(env);
  if (config) return createRendererClient({ config });
  const fail = (path: string): never => {
    const requestId = crypto.randomUUID();
    console.error(JSON.stringify({ severity: 'ERROR', message: 'renderer not configured correctly', path, status: null, request_id: requestId }));
    throw new RendererError({ status: null, requestId, path });
  };
  return { get: async (path) => fail(path), lookup: async (path) => fail(path) };
}

let shared: { client: RendererClient | null } | undefined;

/** The renderer client of this server (rendererClientFor the process environment, made once). */
export function rendererClient(): RendererClient | null {
  shared ??= { client: rendererClientFor() };
  return shared.client;
}
