import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createRendererClient,
  RENDERER_PATHS,
  RENDERER_TIMEOUT_MS,
  RendererError,
  rendererClientFor,
  rendererConfig,
  type RendererConfig,
} from '../../src/api/server';

const API = 'https://aqarati-api-abc123-ww.a.run.app';
const METADATA = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity';

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
/** An unsigned token in the OIDC shape: the client reads only exp; the API checks the signature. */
const idToken = (exp: number) => `${base64url({ alg: 'RS256' })}.${base64url({ aud: API, exp })}.sig`;

const page = { items: [], next_cursor: null, truncated: false };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const staging: RendererConfig = { baseUrl: `${API}/api/v1`, audience: API, appEnv: 'staging', buildId: 'abc1234' };
const development: RendererConfig = { ...staging, appEnv: 'development' };

type Call = { url: string; init: RequestInit };

function fakeFetch(answer: (url: string) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, init });
    return answer(url);
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, calls, api: () => calls.filter((c) => !c.url.startsWith(METADATA)) };
}

const headersOf = (call: Call) => new Headers(call.init.headers);

beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('renderer client: token', () => {
  it('sends Bearer renderer-local in development and never asks the metadata server', async () => {
    const f = fakeFetch(() => json(200, page));
    await createRendererClient({ config: development, fetch: f.fetch }).get('/properties', { locale: 'en' });
    expect(f.calls.some((c) => c.url.startsWith(METADATA))).toBe(false);
    expect(headersOf(f.api()[0]!).get('authorization')).toBe('Bearer renderer-local');
  });

  it('asks the metadata server for an ID token for the API audience with Metadata-Flavor: Google', async () => {
    const now = 1_000_000_000_000;
    const f = fakeFetch((url) => (url.startsWith(METADATA) ? new Response(idToken(now / 1000 + 3600)) : json(200, page)));
    await createRendererClient({ config: staging, fetch: f.fetch, now: () => now }).get('/properties', { locale: 'en' });
    const metadata = f.calls.filter((c) => c.url.startsWith(METADATA));
    expect(metadata).toHaveLength(1);
    expect(metadata[0]!.url).toBe(`${METADATA}?audience=${encodeURIComponent(API)}`);
    expect(headersOf(metadata[0]!).get('metadata-flavor')).toBe('Google');
    expect(headersOf(f.api()[0]!).get('authorization')).toBe(`Bearer ${idToken(now / 1000 + 3600)}`);
  });

  it('reuses the token until five minutes before exp, then fetches a new one', async () => {
    let now = 1_000_000_000_000;
    const exp = now / 1000 + 3600;
    const f = fakeFetch((url) => (url.startsWith(METADATA) ? new Response(idToken(exp)) : json(200, page)));
    const client = createRendererClient({ config: staging, fetch: f.fetch, now: () => now });
    const metadataCalls = () => f.calls.filter((c) => c.url.startsWith(METADATA)).length;

    await client.get('/properties', { locale: 'en' });
    now = (exp - 301) * 1000;
    await client.get('/properties', { locale: 'ar' });
    expect(metadataCalls()).toBe(1);

    now = (exp - 300) * 1000;
    await client.get('/properties', { locale: 'en' });
    expect(metadataCalls()).toBe(2);
  });

  it('shares one metadata request between parallel renders', async () => {
    const now = 1_000_000_000_000;
    const f = fakeFetch((url) => (url.startsWith(METADATA) ? new Response(idToken(now / 1000 + 3600)) : json(200, page)));
    const client = createRendererClient({ config: staging, fetch: f.fetch, now: () => now });
    await Promise.all([1, 2, 3].map(() => client.get('/properties', { locale: 'en' })));
    expect(f.calls.filter((c) => c.url.startsWith(METADATA))).toHaveLength(1);
  });

  it('never caches a token without a usable exp, and fails the call when the metadata server fails', async () => {
    const f = fakeFetch((url) => (url.startsWith(METADATA) ? new Response('not-a-token') : json(200, page)));
    const client = createRendererClient({ config: staging, fetch: f.fetch });
    await expect(client.get('/properties', { locale: 'en' })).rejects.toBeInstanceOf(RendererError);
    const down = fakeFetch((url) => (url.startsWith(METADATA) ? new Response('', { status: 500 }) : json(200, page)));
    await expect(createRendererClient({ config: staging, fetch: down.fetch }).get('/properties', { locale: 'en' })).rejects.toBeInstanceOf(
      RendererError,
    );
    expect(down.api()).toHaveLength(0);
  });
});

describe('renderer client: requests', () => {
  it('sends GET with Accept-Language from the page locale, a request id and X-Client web/<build>', async () => {
    const f = fakeFetch(() => json(200, page));
    await createRendererClient({ config: development, fetch: f.fetch }).get('/properties', {
      locale: 'ar',
      query: { sort: 'newest', limit: 8 },
    });
    const call = f.api()[0]!;
    expect(call.url).toBe(`${API}/api/v1/properties?sort=newest&limit=8`);
    expect(call.init.method).toBe('GET');
    expect(call.init.body).toBeUndefined();
    const headers = headersOf(call);
    expect(headers.get('accept-language')).toBe('ar');
    expect(headers.get('x-request-id')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(headers.get('x-client')).toBe('web/abc1234');
    expect(headers.get('accept')).toBe('application/json');
    // Only these headers: never a visitor's cookie, token or header.
    expect([...headers.keys()].sort()).toEqual(['accept', 'accept-language', 'authorization', 'x-client', 'x-request-id']);
    expect(call.init.credentials).toBe('omit');
  });

  it('uses a new request id for every call', async () => {
    const f = fakeFetch(() => json(200, page));
    const client = createRendererClient({ config: development, fetch: f.fetch });
    await client.get('/properties', { locale: 'en' });
    await client.get('/properties', { locale: 'en' });
    expect(headersOf(f.api()[0]!).get('x-request-id')).not.toBe(headersOf(f.api()[1]!).get('x-request-id'));
  });

  it('fills path parameters', async () => {
    const f = fakeFetch(() => json(200, {}));
    await createRendererClient({ config: development, fetch: f.fetch }).get('/properties/{property_id}', {
      locale: 'en',
      params: { property_id: '0192f3a1-7b2c-7d4e-9f10-000000000101' },
    });
    expect(f.api()[0]!.url).toBe(`${API}/api/v1/properties/0192f3a1-7b2c-7d4e-9f10-000000000101`);
  });

  it('answers not found, without calling the API, for an empty, dot-segment or slashed path parameter', async () => {
    const f = fakeFetch(() => json(200, {}));
    const client = createRendererClient({ config: development, fetch: f.fetch });
    for (const value of ['', '.', '..', '../me', 'a/b', 'a%2Fb', 'x?y', 'é']) {
      const error = await client
        .get('/professionals/{professional_id}/projects', { locale: 'en', params: { professional_id: value } })
        .catch((e: unknown) => e);
      expect((error as { digest?: string }).digest, value).toMatch(/^NEXT_HTTP_ERROR_FALLBACK;404/);
    }
    expect(f.calls).toHaveLength(0);
  });

  it('refuses at run time a path outside the allow-list (and the list has no /me, /ads or write routes)', async () => {
    const f = fakeFetch(() => json(200, page));
    const client = createRendererClient({ config: development, fetch: f.fetch });
    await expect(client.get('/me' as never, { locale: 'en' } as never)).rejects.toThrow(/not a renderer operation/);
    expect(f.calls).toHaveLength(0);
    expect(RENDERER_PATHS).not.toContain('/me');
    expect(RENDERER_PATHS).not.toContain('/ads');
    expect(RENDERER_PATHS.some((path) => path.startsWith('/me') || path.startsWith('/admin') || path.includes('documents'))).toBe(false);
  });

  it('gives up after 30 seconds with a RendererError', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers();
    const f = fakeFetch(
      (url) =>
        new Promise<Response>((_, reject) => {
          const signal = f.calls.find((c) => c.url === url)?.init.signal;
          signal?.addEventListener('abort', () => reject(signal.reason));
        }),
    );
    const result = createRendererClient({ config: development, fetch: f.fetch }).get('/properties', { locale: 'en' });
    const settled = expect(result).rejects.toBeInstanceOf(RendererError);
    await vi.advanceTimersByTimeAsync(RENDERER_TIMEOUT_MS - 1);
    expect(f.api()[0]!.init.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await settled;
    expect(RENDERER_TIMEOUT_MS).toBe(30_000);
  });
});

describe('renderer client: answers', () => {
  it('returns the JSON body of a 200', async () => {
    const f = fakeFetch(() => json(200, { ...page, truncated: true }));
    await expect(createRendererClient({ config: development, fetch: f.fetch }).get('/properties', { locale: 'en' })).resolves.toEqual({
      ...page,
      truncated: true,
    });
  });

  it('maps 404 to the not-found page', async () => {
    const f = fakeFetch(() => json(404, { error: { code: 'NOT_FOUND', message: 'x', request_id: 'req-1', details: [] } }));
    const error = await createRendererClient({ config: development, fetch: f.fetch })
      .get('/properties/{property_id}', { locale: 'en', params: { property_id: '0192f3a1-7b2c-7d4e-9f10-000000000101' } })
      .catch((e: unknown) => e);
    expect((error as { digest?: string }).digest).toMatch(/^NEXT_HTTP_ERROR_FALLBACK;404/);
  });

  it('turns any other failure into a RendererError with the API request id, logging no query values', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = fakeFetch(() => json(503, { error: { code: 'UNAVAILABLE', message: 'x', request_id: 'req-api-1', details: [] } }));
    const error = (await createRendererClient({ config: development, fetch: f.fetch })
      .get('/properties', { locale: 'en', query: { governorate_id: '0192a1b2-c3d4-7e5f-8a6b-000000000010' } })
      .catch((e: unknown) => e)) as RendererError;
    expect(error).toBeInstanceOf(RendererError);
    expect(error.status).toBe(503);
    expect(error.requestId).toBe('req-api-1');
    expect(error.digest).toBe('renderer:req-api-1');
    const lines = log.mock.calls.map((args) => args.join(' '));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('/properties');
    expect(lines[0]).not.toContain('0192a1b2-c3d4-7e5f-8a6b-000000000010');
  });

  it('keeps its own request id when the API is unreachable or answers without one', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const down = fakeFetch(() => Promise.reject(new TypeError('fetch failed')));
    const error = (await createRendererClient({ config: development, fetch: down.fetch })
      .get('/properties', { locale: 'en' })
      .catch((e: unknown) => e)) as RendererError;
    expect(error.status).toBeNull();
    expect(error.requestId).toBe(headersOf(down.api()[0]!).get('x-request-id'));
    const odd = fakeFetch(() => json(500, { error: { request_id: '<script>' } }));
    const second = (await createRendererClient({ config: development, fetch: odd.fetch })
      .get('/properties', { locale: 'en' })
      .catch((e: unknown) => e)) as RendererError;
    expect(second.requestId).toBe(headersOf(odd.api()[0]!).get('x-request-id'));
  });
});

describe('rendererConfig', () => {
  it('is null (not configured) without API_INTERNAL_URL, and warns only when a value is not valid', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(rendererConfig({ APP_ENV: 'staging' })).toBeNull();
    expect(warn).not.toHaveBeenCalled();
    expect(rendererConfig({ APP_ENV: 'staging', API_INTERNAL_URL: 'http://aqarati-api' })).toBeNull();
    expect(rendererConfig({ APP_ENV: 'staging', API_INTERNAL_URL: `${API}/path` })).toBeNull();
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls.join(' ')).not.toContain('aqarati-api');
  });

  it('never treats a production server without APP_ENV as development', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(rendererConfig({ NODE_ENV: 'production', API_INTERNAL_URL: 'http://localhost:3199' })).toBeNull();
    expect(rendererConfig({ NODE_ENV: 'production', API_INTERNAL_URL: API })?.appEnv).toBe('production');
  });

  it('reads an https origin, the build and the environment; http only in development', () => {
    expect(rendererConfig({ APP_ENV: 'staging', API_INTERNAL_URL: `${API}/`, BUILD_ID: 'abc1234' })).toEqual(staging);
    expect(rendererConfig({ APP_ENV: 'development', API_INTERNAL_URL: 'http://localhost:3199' })).toEqual({
      baseUrl: 'http://localhost:3199/api/v1',
      audience: 'http://localhost:3199',
      appEnv: 'development',
      buildId: 'local',
    });
  });
});

describe('rendererClientFor', () => {
  it('is null when API_INTERNAL_URL is not set (the landing leaves out its listings)', () => {
    expect(rendererClientFor({ APP_ENV: 'staging' })).toBeNull();
  });

  it('fails every call (the error page) when API_INTERNAL_URL is set but not valid', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const client = rendererClientFor({ APP_ENV: 'staging', API_INTERNAL_URL: 'http://aqarati-api' });
    expect(client).not.toBeNull();
    await expect(client!.get('/properties', { locale: 'en' })).rejects.toBeInstanceOf(RendererError);
  });
});

describe('renderer client: lookup (the listing detail gate)', () => {
  const id = '0192f3a1-7b2c-7d4e-9f10-000000000101';
  const expired = [
    { field: 'status', code: 'expired' },
    { field: 'category', code: 'residential' },
    { field: 'listing_type', code: 'rent' },
  ];

  it('returns the body of a 200 as found', async () => {
    const f = fakeFetch(() => json(200, { id }));
    await expect(
      createRendererClient({ config: development, fetch: f.fetch }).lookup('/properties/{property_id}', { locale: 'en', params: { property_id: id } }),
    ).resolves.toEqual({ found: true, body: { id } });
  });

  it('returns a 404 with its details instead of throwing the not-found page', async () => {
    const f = fakeFetch(() => json(404, { error: { code: 'NOT_FOUND', message: 'x', request_id: 'req-1', details: expired } }));
    await expect(
      createRendererClient({ config: development, fetch: f.fetch }).lookup('/properties/{property_id}', { locale: 'ar', params: { property_id: id } }),
    ).resolves.toEqual({ found: false, details: expired });
  });

  it('returns empty details for a 404 without a usable error body', async () => {
    const f = fakeFetch(() => new Response('not json', { status: 404 }));
    await expect(
      createRendererClient({ config: development, fetch: f.fetch }).lookup('/properties/{property_id}', { locale: 'en', params: { property_id: id } }),
    ).resolves.toEqual({ found: false, details: [] });
  });

  it('answers not found without calling the API for a malformed path parameter', async () => {
    const f = fakeFetch(() => json(200, {}));
    await expect(
      createRendererClient({ config: development, fetch: f.fetch }).lookup('/properties/{property_id}', { locale: 'en', params: { property_id: '..' } }),
    ).resolves.toEqual({ found: false, details: [] });
    expect(f.api()).toHaveLength(0);
  });

  it('throws a RendererError for any other failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = fakeFetch(() => json(503, { error: { code: 'UNAVAILABLE', message: 'x', request_id: 'req-9', details: [] } }));
    const error = await createRendererClient({ config: development, fetch: f.fetch })
      .lookup('/properties/{property_id}', { locale: 'en', params: { property_id: id } })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RendererError);
    expect((error as RendererError).requestId).toBe('req-9');
  });
});

describe('renderer client: lookup timeout', () => {
  it('gives up after the shorter timeout a caller asks for (never longer than 30 seconds)', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const calls: number[] = [];
    const fetch = (async (_url: RequestInfo | URL, init: RequestInit = {}) =>
      new Promise<Response>((_resolve, reject) => {
        calls.push(Date.now());
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof globalThis.fetch;
    const client = createRendererClient({ config: development, fetch });
    const id = '0192f3a1-7b2c-7d4e-9f10-000000000101';
    const short = client.lookup('/properties/{property_id}', { locale: 'en', params: { property_id: id } }, { timeoutMs: 3_000 }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await short).toBeInstanceOf(RendererError);
    let settled = false;
    const long = client
      .lookup('/properties/{property_id}', { locale: 'en', params: { property_id: id } }, { timeoutMs: 60_000 })
      .catch((e: unknown) => e)
      .finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(RENDERER_TIMEOUT_MS - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await long).toBeInstanceOf(RendererError);
    expect(calls).toHaveLength(2);
  });
});
