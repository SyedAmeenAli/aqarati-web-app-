import { describe, expect, it, vi } from 'vitest';
import { AuthFailure, type AuthPort } from '../../src/platform/auth';
import { SessionStore } from '../../src/state/session-store';

const ME = (accountState = 'active') => ({
  user: { id: 'u1', email: 'a@example.test', phone: null, phone_verified: true, first_name: 'Sample', last_name: 'Buyer', preferred_locale: 'en', account_state: accountState, created_at: '2026-11-01T00:00:00Z' },
  roles: ['buyer'],
  role_grants: [],
  workspace: { kind: 'buyer', business_available: false },
  organizations: [],
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string) => json(status, { error: { code, message: 'm', request_id: 'r', details: [] } });

/** Firebase stand-in: one user at most; signIn accepts one password. */
class FakeAuth implements AuthPort {
  uid: string | null = null;
  token = 'token-1';
  keep: boolean | undefined;
  signOuts = 0;
  failWith: AuthFailure | undefined;
  refreshFailure: AuthFailure | Error | undefined;
  private listeners = new Set<(uid: string | null) => void>();

  onUserChanged(listener: (uid: string | null) => void) {
    this.listeners.add(listener);
    queueMicrotask(() => listener(this.uid));
    return () => this.listeners.delete(listener);
  }
  async signIn(_email: string, password: string, keepSignedIn: boolean) {
    if (this.failWith) throw this.failWith;
    if (password !== 'right') throw new AuthFailure('invalidCredentials');
    this.keep = keepSignedIn;
    this.set('u1');
  }
  async signOut() {
    this.signOuts++;
    this.set(null);
  }
  async idToken(forceRefresh: boolean) {
    if (this.uid === null) return null;
    if (forceRefresh) {
      if (this.refreshFailure) throw this.refreshFailure;
      this.token = 'token-2';
    }
    return this.token;
  }
  appCheck: string | null = null;
  async appCheckToken() {
    return this.appCheck;
  }
  set(uid: string | null) {
    this.uid = uid;
    for (const listener of this.listeners) listener(uid);
  }
}

function setup(answers: (Response | ((r: Request) => Response))[] = [], signedInAs: string | null = null) {
  const auth = new FakeAuth();
  auth.uid = signedInAs;
  const seen: Request[] = [];
  const fetch = vi.fn(async (request: Request) => {
    seen.push(request);
    const next = answers.shift() ?? json(200, ME());
    return typeof next === 'function' ? next(request) : next;
  });
  const cleanup = vi.fn(async () => {});
  const clearDrafts = vi.fn(async () => {});
  const store = new SessionStore({
    auth,
    baseUrl: 'https://api.example.test/api/v1',
    locale: 'en',
    buildId: 'b1',
    fetch,
    cleanups: () => [cleanup],
    clearDrafts,
    retryDelaysMs: [],
  });
  return { auth, store, fetch, seen, cleanup, clearDrafts };
}

const settled = (store: SessionStore) =>
  vi.waitFor(() => expect(['loading']).not.toContain(store.getState().status));

describe('SessionStore: start', () => {
  it('is signed out when Firebase has no user, without calling the API', async () => {
    const { store, fetch } = setup();
    store.start();
    await settled(store);
    expect(store.getState()).toEqual({ status: 'signedOut' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('restores a user and reads GET /me', async () => {
    const { store, seen } = setup([], 'u1');
    store.start();
    await settled(store);
    expect(store.getState()).toMatchObject({ status: 'signedIn', me: { user: { first_name: 'Sample' } } });
    expect(seen[0]?.url).toBe('https://api.example.test/api/v1/me');
    expect(seen[0]?.headers.get('authorization')).toBe('Bearer token-1');
  });

  it('is unavailable when sign-in is not configured', async () => {
    const store = new SessionStore({ auth: null, baseUrl: null, locale: 'en', buildId: 'b1' });
    store.start();
    expect(store.getState()).toEqual({ status: 'unavailable' });
    expect(await store.signIn('a@example.test', 'right', false)).toEqual({ ok: false, error: 'unavailable' });
  });

  it('offers a retry when GET /me cannot be reached, and the retry recovers', async () => {
    const { store } = setup([failure(500, 'INTERNAL')], 'u1');
    store.start();
    await settled(store);
    expect(store.getState()).toEqual({ status: 'error' });
    await store.refresh();
    expect(store.getState().status).toBe('signedIn');
  });

  it('signs out a deleted account', async () => {
    const { store, auth } = setup([json(200, ME('deleted'))], 'u1');
    store.start();
    await vi.waitFor(() => expect(store.getState().status).toBe('signedOut'));
    expect(auth.signOuts).toBe(1);
  });
});

describe('SessionStore: sign in', () => {
  it('signs in with session persistence by default and loads the account', async () => {
    const { store, auth, fetch } = setup();
    store.start();
    await settled(store);
    expect(await store.signIn('a@example.test', 'right', false)).toEqual({ ok: true });
    expect(auth.keep).toBe(false);
    expect(store.getState()).toMatchObject({ status: 'signedIn' });
    // The sign-in and the auth event share one GET /me.
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('passes "keep me signed in" to Firebase', async () => {
    const { store, auth } = setup();
    store.start();
    await store.signIn('a@example.test', 'right', true);
    expect(auth.keep).toBe(true);
  });

  it('gives one generic error for a wrong password, whatever the account', async () => {
    const { store, auth } = setup();
    store.start();
    await settled(store);
    expect(await store.signIn('a@example.test', 'wrong', false)).toEqual({ ok: false, error: 'invalidCredentials' });
    auth.failWith = new AuthFailure('invalidCredentials');
    expect(await store.signIn('nobody@example.test', 'right', false)).toEqual({ ok: false, error: 'invalidCredentials' });
    expect(store.getState()).toEqual({ status: 'signedOut' });
  });

  it('gives a disabled (suspended) user the same generic error: Firebase says so even for a wrong password', async () => {
    const { store, auth } = setup();
    store.start();
    auth.failWith = new AuthFailure('accountUnavailable');
    expect(await store.signIn('a@example.test', 'wrong', false)).toEqual({ ok: false, error: 'invalidCredentials' });
  });

  it('maps the other Firebase failures', async () => {
    const { store, auth } = setup();
    store.start();
    for (const [reason, error] of [
      ['tooManyRequests', 'tooManyRequests'],
      ['network', 'network'],
      ['unknown', 'generic'],
    ] as const) {
      auth.failWith = new AuthFailure(reason);
      expect(await store.signIn('a@example.test', 'right', false)).toEqual({ ok: false, error });
    }
  });

  it('an account the API refuses right after sign-in is signed out with its reason, not a sign-in error', async () => {
    const { store, auth } = setup([failure(401, 'UNAUTHENTICATED')]);
    store.start();
    await settled(store);
    expect(await store.signIn('a@example.test', 'right', false)).toEqual({ ok: false, error: 'signedOut' });
    expect(store.getState()).toEqual({ status: 'signedOut', reason: 'signInAgain' });
    expect(auth.signOuts).toBe(1);
  });

  it('reports a suspended account found at sign-in', async () => {
    const { store } = setup([failure(403, 'ACCOUNT_SUSPENDED')]);
    store.start();
    await settled(store);
    expect(await store.signIn('a@example.test', 'right', false)).toEqual({ ok: false, error: 'suspended' });
    expect(store.getState()).toEqual({ status: 'suspended' });
  });
});

describe('SessionStore: the API ends the session', () => {
  it('refreshes an expired token once and stays signed in', async () => {
    const { store, seen, auth } = setup([failure(401, 'TOKEN_EXPIRED'), json(200, ME())], 'u1');
    store.start();
    await settled(store);
    expect(store.getState().status).toBe('signedIn');
    expect(seen.map((r) => r.headers.get('authorization'))).toEqual(['Bearer token-1', 'Bearer token-2']);
    expect(auth.signOuts).toBe(0);
  });

  it('SESSION_REVOKED signs out with its reason and clears what belongs to the session', async () => {
    const { store, auth, cleanup, clearDrafts } = setup([failure(401, 'SESSION_REVOKED')], 'u1');
    store.start();
    await vi.waitFor(() => expect(store.getState()).toEqual({ status: 'signedOut', reason: 'revoked' }));
    expect(auth.signOuts).toBe(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(clearDrafts).toHaveBeenCalledTimes(1);
  });

  it('ACCOUNT_SUSPENDED shows the suspension page and signs out of Firebase', async () => {
    const { store, auth, clearDrafts } = setup([failure(403, 'ACCOUNT_SUSPENDED')], 'u1');
    store.start();
    await vi.waitFor(() => expect(auth.signOuts).toBe(1));
    expect(store.getState()).toEqual({ status: 'suspended' });
    expect(clearDrafts).toHaveBeenCalledTimes(1);
    store.acknowledgeSuspension();
    expect(store.getState()).toEqual({ status: 'signedOut' });
  });

  it('a refused refresh signs out with "please sign in again"', async () => {
    const { store, auth } = setup([failure(401, 'TOKEN_EXPIRED')], 'u1');
    auth.refreshFailure = new AuthFailure('sessionExpired');
    store.start();
    await vi.waitFor(() => expect(store.getState()).toEqual({ status: 'signedOut', reason: 'signInAgain' }));
  });

  it('a refresh that could not be done keeps the session (retry offered)', async () => {
    const { store, auth } = setup([failure(401, 'TOKEN_EXPIRED')], 'u1');
    auth.refreshFailure = new AuthFailure('network');
    store.start();
    await settled(store);
    expect(store.getState()).toEqual({ status: 'error' });
    expect(auth.signOuts).toBe(0);
  });

  it('426 UPGRADE_REQUIRED raises the reload banner', async () => {
    const { store } = setup([failure(426, 'UPGRADE_REQUIRED')], 'u1');
    store.start();
    await settled(store);
    expect(store.upgradeRequired()).toBe(true);
  });

  it('follows Firebase when it loses the user', async () => {
    const { store, auth } = setup([], 'u1');
    store.start();
    await settled(store);
    auth.set(null);
    expect(store.getState()).toEqual({ status: 'signedOut' });
  });
});

describe('SessionStore: public calls', () => {
  it('sends App Check but never the ID token, even when signed in', async () => {
    const { store, auth, seen } = setup([json(200, ME()), json(200, { min_supported_version: null, min_web_build: '0', flags: {} })], 'u1');
    auth.appCheck = 'app-check-1';
    store.start();
    await settled(store);
    await store.publicApi!.GET('/app/config', { params: { query: { platform: 'web' } } });
    const request = seen.at(-1)!;
    expect(request.url).toBe('https://api.example.test/api/v1/app/config?platform=web');
    expect(request.headers.get('x-firebase-appcheck')).toBe('app-check-1');
    expect(request.headers.has('authorization')).toBe(false);
  });
});

describe('SessionStore: sign out', () => {
  it('clears the session, the drafts and the caches, then signs out of Firebase', async () => {
    const { store, auth, cleanup, clearDrafts } = setup([], 'u1');
    store.start();
    await settled(store);
    await store.signOut();
    expect(store.getState()).toEqual({ status: 'signedOut', reason: 'signedOut' });
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(clearDrafts).toHaveBeenCalledTimes(1);
    expect(auth.signOuts).toBe(1);
  });

  it('signs out even when a clean-up step fails', async () => {
    const { store, auth, cleanup, clearDrafts } = setup([], 'u1');
    cleanup.mockRejectedValueOnce(new Error('cache'));
    clearDrafts.mockRejectedValueOnce(new Error('indexeddb'));
    store.start();
    await settled(store);
    await store.signOut();
    expect(auth.signOuts).toBe(1);
    expect(store.getState().status).toBe('signedOut');
  });

  it('signs out once when several requests end the session together', async () => {
    const { store, auth, cleanup } = setup([], 'u1');
    store.start();
    await settled(store);
    await Promise.all([store.signOut(), store.signOut(), store.handleSessionEnd('revoked')]);
    expect(auth.signOuts).toBe(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('tells subscribers about every change', async () => {
    const { store } = setup([], 'u1');
    const seen: string[] = [];
    store.subscribe(() => seen.push(store.getState().status));
    store.start();
    await settled(store);
    await store.signOut();
    expect(seen).toEqual(['signedIn', 'signedOut']);
  });
});
