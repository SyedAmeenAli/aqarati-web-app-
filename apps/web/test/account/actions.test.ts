import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../../src/api/client';
import { accountProblem, deleteAccount, logOutAll, reauthProblem, saveLanguage, saveProfile } from '../../src/features/account/actions';
import { ApiError } from '../../src/api/errors';
import { AuthFailure } from '../../src/platform/auth';

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string, details: { field: string; code: string }[] = []) =>
  json(status, { error: { code, message: 'm', request_id: 'r', details } });

function setup(answers: (Response | 'drop')[]) {
  const seen: { method: string; path: string; body: string; key: string | null }[] = [];
  const fetch = vi.fn(async (request: Request) => {
    seen.push({ method: request.method, path: new URL(request.url).pathname, body: await request.clone().text(), key: request.headers.get('Idempotency-Key') });
    const next = answers.shift() ?? json(200, {});
    if (next === 'drop') throw new TypeError('Failed to fetch');
    return next;
  });
  const api = createApiClient({
    baseUrl: 'https://api.example.test/api/v1',
    locale: 'en',
    buildId: 'b1',
    fetch,
    retryDelaysMs: [],
    session: { idToken: async () => 'token-1', refreshIdToken: async () => 'token-2' },
  });
  return { api, seen };
}

describe('accountProblem', () => {
  it('maps errors as the app: network, too many requests, anything else', () => {
    expect(accountProblem(new ApiError('network', 0))).toBe('network');
    expect(accountProblem(new ApiError('timeout', 0))).toBe('network');
    expect(accountProblem(new ApiError('response', 429, 'RATE_LIMITED'))).toBe('rateLimited');
    expect(accountProblem(new ApiError('response', 500, 'INTERNAL'))).toBe('generic');
    expect(accountProblem(new Error('x'))).toBe('generic');
  });
});

describe('saveProfile (PATCH /me, the same fields as the app)', () => {
  it('sends only the names that changed, trimmed', async () => {
    const { api, seen } = setup([json(200, {})]);
    expect(await saveProfile(api, { first_name: '  Sara ', last_name: undefined })).toEqual({ ok: true });
    expect(seen[0]).toMatchObject({ method: 'PATCH', path: '/api/v1/me' });
    expect(JSON.parse(seen[0]!.body)).toEqual({ first_name: 'Sara' });
  });

  it('marks the fields a 400 names, and nothing else', async () => {
    const { api } = setup([failure(400, 'VALIDATION_FAILED', [{ field: 'body.last_name', code: 'too_long' }])]);
    expect(await saveProfile(api, { first_name: 'A', last_name: 'B' })).toEqual({ ok: false, invalid: { firstName: false, lastName: true } });
  });

  it('a 400 about another field is a generic problem', async () => {
    const { api } = setup([failure(400, 'VALIDATION_FAILED', [{ field: 'body.email', code: 'x' }])]);
    expect(await saveProfile(api, { first_name: 'A' })).toEqual({ ok: false, problem: 'generic' });
  });

  it('sends nothing when nothing changed', async () => {
    const { api, seen } = setup([]);
    expect(await saveProfile(api, {})).toEqual({ ok: true });
    expect(seen).toHaveLength(0);
  });
});

describe('saveLanguage', () => {
  it('saves preferred_locale', async () => {
    const { api, seen } = setup([json(200, {})]);
    expect(await saveLanguage(api, 'ar')).toBeNull();
    expect(JSON.parse(seen[0]!.body)).toEqual({ preferred_locale: 'ar' });
  });
  it('tells a failure', async () => {
    const { api } = setup(['drop']);
    expect(await saveLanguage(api, 'ar')).toBe('network');
  });
});

describe('logOutAll (POST /auth/log-out-all)', () => {
  it('posts once with an idempotency key', async () => {
    const { api, seen } = setup([json(204)]);
    expect(await logOutAll(api)).toBeNull();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ method: 'POST', path: '/api/v1/auth/log-out-all' });
    expect(seen[0]!.key).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('tells a failure (the session stays)', async () => {
    const { api } = setup([failure(429, 'RATE_LIMITED')]);
    expect(await logOutAll(api)).toBe('rateLimited');
  });
});

describe('deleteAccount (DELETE /me)', () => {
  it('returns the erase date on 202', async () => {
    const { api, seen } = setup([json(202, { deletion_scheduled_at: '2027-01-03T08:00:00Z' })]);
    expect(await deleteAccount(api)).toEqual({ kind: 'scheduled', erasedOn: '2027-01-03T08:00:00Z' });
    expect(seen[0]).toMatchObject({ method: 'DELETE', path: '/api/v1/me' });
  });

  it('asks for the password again on 403 RECENT_SIGN_IN_REQUIRED', async () => {
    const { api } = setup([failure(403, 'FORBIDDEN', [{ field: 'auth_time', code: 'RECENT_SIGN_IN_REQUIRED' }])]);
    expect(await deleteAccount(api)).toEqual({ kind: 'recentSignIn' });
  });

  it('never calls the admin step-up route', async () => {
    const { api, seen } = setup([json(202, { deletion_scheduled_at: '2027-01-03T08:00:00Z' })]);
    await deleteAccount(api);
    expect(seen.map((request) => request.path)).toEqual(['/api/v1/me']);
  });

  it('tells any other failure', async () => {
    const { api } = setup([failure(403, 'FORBIDDEN')]);
    expect(await deleteAccount(api)).toEqual({ kind: 'failed', problem: 'generic' });
  });
});

describe('reauthProblem', () => {
  it('maps Firebase refusals as the app', () => {
    expect(reauthProblem(new AuthFailure('invalidCredentials'))).toBe('wrongPassword');
    expect(reauthProblem(new AuthFailure('tooManyRequests'))).toBe('throttled');
    expect(reauthProblem(new AuthFailure('accountUnavailable'))).toBe('unavailable');
    expect(reauthProblem(new AuthFailure('network'))).toBe('network');
    expect(reauthProblem(new AuthFailure('unknown'))).toBe('generic');
    expect(reauthProblem(new Error('x'))).toBe('generic');
  });
});
