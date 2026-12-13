import { describe, expect, it, vi } from 'vitest';
import { call, createApiClient, newIdempotencyKey, type SessionHooks } from '../../src/api/client';
import { ApiError } from '../../src/api/errors';

const BASE = 'https://api.example.test/api/v1';
const ME = {
  user: { id: 'u1', email: 'a@example.test', phone: null, phone_verified: true, first_name: 'Sample', last_name: 'Buyer', preferred_locale: 'en', account_state: 'active', created_at: '2026-11-01T00:00:00Z' },
  roles: ['buyer'],
  role_grants: [],
  workspace: { kind: 'buyer', business_available: false },
  organizations: [],
};

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const failure = (status: number, code: string, headers: Record<string, string> = {}) =>
  json(status, { error: { code, message: 'm', request_id: 'r', details: [] } }, headers);

/** A fetch that answers from a script and records what it was sent. */
function scripted(...answers: (Response | Error | ((request: Request) => Response | Promise<Response>))[]) {
  const seen: Request[] = [];
  const fetch = vi.fn(async (request: Request) => {
    seen.push(request);
    const next = answers.shift() ?? json(200, ME);
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next(request) : next;
  });
  return { fetch, seen };
}

function hooks(overrides: Partial<SessionHooks> = {}) {
  let token = 'token-1';
  const ends: string[] = [];
  const session: SessionHooks = {
    idToken: async () => token,
    refreshIdToken: vi.fn(async () => {
      token = 'token-2';
      return token;
    }),
    appCheckToken: async () => 'app-check-1',
    onSessionEnd: (end) => ends.push(end),
    onUpgradeRequired: vi.fn(),
    ...overrides,
  };
  return { session, ends };
}

const client = (fetch: (request: Request) => Promise<Response>, session?: SessionHooks) =>
  createApiClient({ baseUrl: BASE, locale: 'ar', buildId: 'abc1234', fetch, session, retryDelaysMs: [1, 1], sleep: async () => {} });

describe('createApiClient: headers', () => {
  it('sends the language, the client build and a new request ID on every call', async () => {
    const { fetch, seen } = scripted(json(200, { min_supported_version: null, min_web_build: '0', flags: {} }), json(200, {}));
    const api = client(fetch);
    const options = { params: { query: { platform: 'web' as const } } };
    await api.GET('/app/config', options);
    await api.GET('/app/config', options);
    const [first, second] = seen;
    expect(first?.url).toBe(`${BASE}/app/config?platform=web`);
    expect(first?.headers.get('accept-language')).toBe('ar');
    expect(first?.headers.get('x-client')).toBe('web/abc1234');
    expect(first?.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(second?.headers.get('x-request-id')).not.toBe(first?.headers.get('x-request-id'));
  });

  it('adds the Bearer ID token and the App Check token when signed in', async () => {
    const { fetch, seen } = scripted();
    await client(fetch, hooks().session).GET('/me');
    expect(seen[0]?.headers.get('authorization')).toBe('Bearer token-1');
    expect(seen[0]?.headers.get('x-firebase-appcheck')).toBe('app-check-1');
  });

  it('sends neither token when there is no session, or App Check is off', async () => {
    const { fetch, seen } = scripted(json(200, {}), json(200, {}));
    await client(fetch).GET('/me');
    await client(fetch, hooks({ idToken: async () => null, appCheckToken: async () => null }).session).GET('/me');
    for (const request of seen) {
      expect(request.headers.has('authorization')).toBe(false);
      expect(request.headers.has('x-firebase-appcheck')).toBe(false);
    }
  });

  it('still calls the API when App Check fails to give a token', async () => {
    const { fetch, seen } = scripted();
    await client(fetch, hooks({ appCheckToken: async () => Promise.reject(new Error('recaptcha')) }).session).GET('/me');
    expect(seen).toHaveLength(1);
    expect(seen[0]?.headers.has('x-firebase-appcheck')).toBe(false);
  });

  it('sends the Idempotency-Key of a POST and refuses a POST without one', async () => {
    const { fetch, seen } = scripted(new Response(null, { status: 204 }));
    const api = client(fetch, hooks().session);
    const key = newIdempotencyKey();
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    await api.POST('/auth/log-out-all', { params: { header: { 'Idempotency-Key': key } } });
    expect(seen[0]?.headers.get('idempotency-key')).toBe(key);
    // @ts-expect-error the contract requires the header; the wrapper refuses it at run time too
    await expect(api.POST('/auth/log-out-all', {})).rejects.toThrow(/Idempotency-Key/);
    expect(seen).toHaveLength(1);
  });
});

describe('createApiClient: expired token', () => {
  it('refreshes once and replays the request with the new token', async () => {
    const { fetch, seen } = scripted(failure(401, 'TOKEN_EXPIRED'), json(200, ME));
    const { session, ends } = hooks();
    const me = await call(client(fetch, session).GET('/me'));
    expect(me.user.first_name).toBe('Sample');
    expect(session.refreshIdToken).toHaveBeenCalledTimes(1);
    expect(seen.map((r) => r.headers.get('authorization'))).toEqual(['Bearer token-1', 'Bearer token-2']);
    expect(seen[1]?.headers.get('x-request-id')).not.toBe(seen[0]?.headers.get('x-request-id'));
    expect(ends).toEqual([]);
  });

  it('shares one refresh between requests that fail at the same time (single flight)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const refreshIdToken = vi.fn(async () => {
      await gate;
      return 'token-2';
    });
    const { fetch } = scripted(failure(401, 'TOKEN_EXPIRED'), failure(401, 'TOKEN_EXPIRED'), failure(401, 'TOKEN_EXPIRED'));
    const api = client(fetch, hooks({ refreshIdToken }).session);
    const calls = [api.GET('/me'), api.GET('/me'), api.GET('/me')];
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    release();
    const results = await Promise.all(calls);
    expect(refreshIdToken).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r.response.status === 200)).toBe(true);
  });

  it('replays a POST with the same Idempotency-Key and body', async () => {
    const { fetch, seen } = scripted(failure(401, 'TOKEN_EXPIRED'), new Response(null, { status: 204 }));
    await client(fetch, hooks().session).POST('/auth/log-out-all', { params: { header: { 'Idempotency-Key': 'k-1' } } });
    expect(seen.map((r) => r.headers.get('idempotency-key'))).toEqual(['k-1', 'k-1']);
    expect(seen.map((r) => r.method)).toEqual(['POST', 'POST']);
  });

  it('replays only once: a second TOKEN_EXPIRED ends the session', async () => {
    const { fetch } = scripted(failure(401, 'TOKEN_EXPIRED'), failure(401, 'TOKEN_EXPIRED'));
    const { session, ends } = hooks();
    const result = await client(fetch, session).GET('/me');
    expect(result.response.status).toBe(401);
    expect(session.refreshIdToken).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(ends).toEqual(['signInAgain']);
  });

  it('ends the session when Firebase refuses the refresh', async () => {
    const { fetch } = scripted(failure(401, 'TOKEN_EXPIRED'));
    const { session, ends } = hooks({ refreshIdToken: vi.fn(async () => null) });
    expect((await client(fetch, session).GET('/me')).response.status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(ends).toEqual(['signInAgain']);
  });

  it('keeps the session when the refresh could not be done (offline)', async () => {
    const { fetch } = scripted(failure(401, 'TOKEN_EXPIRED'));
    const { session, ends } = hooks({ refreshIdToken: vi.fn(async () => Promise.reject(new Error('offline'))) });
    expect((await client(fetch, session).GET('/me')).response.status).toBe(401);
    expect(ends).toEqual([]);
  });

  it('never refreshes for a request sent without a token', async () => {
    const { fetch } = scripted(failure(401, 'TOKEN_EXPIRED'));
    const { session, ends } = hooks({ idToken: async () => null });
    await client(fetch, session).GET('/me');
    expect(session.refreshIdToken).not.toHaveBeenCalled();
    expect(ends).toEqual([]);
  });
});

describe('createApiClient: the API ends the session', () => {
  it.each([
    [401, 'SESSION_REVOKED', 'revoked'],
    [403, 'ACCOUNT_SUSPENDED', 'suspended'],
    [401, 'UNAUTHENTICATED', 'signInAgain'],
  ])('%i %s → %s', async (status, code, end) => {
    const { fetch } = scripted(failure(status, code));
    const { session, ends } = hooks();
    const error = await call(client(fetch, session).GET('/me')).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(code);
    expect(ends).toEqual([end]);
    expect(session.refreshIdToken).not.toHaveBeenCalled();
  });

  it('leaves the session alone on other errors', async () => {
    const { fetch } = scripted(failure(403, 'FORBIDDEN'), failure(404, 'NOT_FOUND'));
    const { session, ends } = hooks();
    await client(fetch, session).GET('/me');
    await client(fetch, session).GET('/me');
    expect(ends).toEqual([]);
  });

  it('426 UPGRADE_REQUIRED asks for a reload', async () => {
    const { fetch } = scripted(failure(426, 'UPGRADE_REQUIRED'));
    const { session } = hooks();
    await client(fetch, session).GET('/me');
    expect(session.onUpgradeRequired).toHaveBeenCalledTimes(1);
  });
});

describe('createApiClient: retries, limits and timeouts', () => {
  it('retries a GET after a network error or a 503, then succeeds', async () => {
    const { fetch } = scripted(new TypeError('Failed to fetch'), failure(503, 'DEPENDENCY_UNAVAILABLE'), json(200, ME));
    const me = await call(client(fetch, hooks().session).GET('/me'));
    expect(me.roles).toEqual(['buyer']);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('gives up after the last retry with a network error', async () => {
    const { fetch } = scripted(new TypeError('a'), new TypeError('b'), new TypeError('c'));
    const error = await client(fetch).GET('/me').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe('network');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('never retries a POST by itself', async () => {
    const { fetch } = scripted(failure(503, 'DEPENDENCY_UNAVAILABLE'), new TypeError('x'));
    const api = client(fetch, hooks().session);
    const header = { 'Idempotency-Key': 'k-2' };
    expect((await api.POST('/auth/log-out-all', { params: { header } })).response.status).toBe(503);
    await expect(api.POST('/auth/log-out-all', { params: { header } })).rejects.toMatchObject({ kind: 'network' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 429: the error carries Retry-After', async () => {
    const { fetch } = scripted(failure(429, 'RATE_LIMITED', { 'Retry-After': '30' }));
    const error = (await call(client(fetch).GET('/me')).catch((e: unknown) => e)) as ApiError;
    expect(error.code).toBe('RATE_LIMITED');
    expect(error.retryAfterSeconds).toBe(30);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('stops a call that takes longer than the timeout', async () => {
    const hang = (request: Request) =>
      new Promise<Response>((_, reject) => request.signal.addEventListener('abort', () => reject(request.signal.reason)));
    const { fetch } = scripted(hang);
    const api = createApiClient({ baseUrl: BASE, locale: 'en', buildId: 'b', fetch, timeoutMs: 20, retryDelaysMs: [] });
    await expect(api.GET('/me')).rejects.toMatchObject({ kind: 'timeout' });
  });
});

describe('call', () => {
  it('returns the data of a successful call and throws ApiError otherwise', async () => {
    const { fetch } = scripted(json(200, ME), failure(409, 'CONFLICT'));
    const api = client(fetch);
    expect((await call(api.GET('/me'))).user.last_name).toBe('Buyer');
    await expect(call(api.GET('/me'))).rejects.toMatchObject({ status: 409, code: 'CONFLICT', requestId: 'r' });
  });
});
