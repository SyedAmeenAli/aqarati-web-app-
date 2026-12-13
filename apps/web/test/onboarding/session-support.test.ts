import { describe, expect, it, vi } from 'vitest';
import { sanitizePath } from '../../src/lib/telemetry';
import { authFailureReason, type AccountPort, type AuthPort } from '../../src/platform/auth';
import { SessionStore } from '../../src/state/session-store';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string) => json(status, { error: { code, message: 'm', request_id: 'r', details: [] } });
const ME = {
  user: { id: 'u1', email: 'a@example.test', phone: '+96891234567', phone_verified: false, first_name: 'Sample', last_name: 'Person', preferred_locale: 'en', account_state: 'otp_pending', created_at: '2026-12-01T00:00:00Z' },
  roles: ['buyer'],
  role_grants: [],
  workspace: { kind: 'buyer', business_available: false },
  organizations: [],
};

/** Firebase stand-in for registration: createAccount signs the new user in, as the SDK does. */
function fakeAuth() {
  const listeners = new Set<(uid: string | null) => void>();
  let uid: string | null = null;
  const set = (next: string | null) => {
    uid = next;
    for (const listener of listeners) listener(next);
  };
  const auth: AuthPort & AccountPort & { signOuts: number } = {
    signOuts: 0,
    onUserChanged(listener) {
      listeners.add(listener);
      queueMicrotask(() => listener(uid));
      return () => listeners.delete(listener);
    },
    signIn: async () => set('u1'),
    signOut: async () => {
      auth.signOuts++;
      set(null);
    },
    idToken: async () => (uid ? 'token-new' : null),
    appCheckToken: async () => null,
    createAccount: async () => set('u-new'),
    sendEmailVerification: async () => {},
    deleteCurrentUser: async () => set(null),
    sendPasswordReset: async () => {},
  };
  return auth;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('SessionStore registration mode', () => {
  it('does not read GET /me for the new Firebase user until the account exists (its 401 would sign the user out)', async () => {
    const auth = fakeAuth();
    const fetch = vi.fn(async (request: Request) => (request.url.endsWith('/me') ? json(200, ME) : failure(404, 'NOT_FOUND')));
    const store = new SessionStore({ auth, baseUrl: 'https://api.example.test/api/v1', locale: 'en', buildId: 'b1', fetch, retryDelaysMs: [] });
    store.start();
    await tick();
    expect(store.getState()).toEqual({ status: 'signedOut' });

    store.beginRegistration();
    await auth.createAccount('new@example.test', 'Harbour2026');
    await tick();
    expect(fetch).not.toHaveBeenCalled();
    expect(auth.signOuts).toBe(0);

    await store.endRegistration(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(store.getState()).toMatchObject({ status: 'signedIn', me: { user: { account_state: 'otp_pending' } } });
  });

  it('the registration client sends the new user\'s token and never ends the session on 401', async () => {
    const auth = fakeAuth();
    const seen: Request[] = [];
    const fetch = vi.fn(async (request: Request) => {
      seen.push(request);
      return failure(401, 'UNAUTHENTICATED');
    });
    const store = new SessionStore({ auth, baseUrl: 'https://api.example.test/api/v1', locale: 'ar', buildId: 'b1', fetch, retryDelaysMs: [] });
    store.start();
    store.beginRegistration();
    await auth.createAccount('new@example.test', 'Harbour2026');
    await store.registrationApi!.POST('/auth/sign-up', {
      params: { header: { 'Idempotency-Key': 'k-1' } },
      body: { purpose: 'user_to_shop', first_name: 'A', last_name: 'B', phone: '+96891234567', consent: { terms_version: '0.1', privacy_version: '0.1' }, locale: 'ar' },
    });
    await tick();
    expect(seen[0]!.headers.get('Authorization')).toBe('Bearer token-new');
    expect(seen[0]!.headers.get('Idempotency-Key')).toBe('k-1');
    expect(auth.signOuts).toBe(0);
    await store.endRegistration(false);
    expect(store.getState()).toEqual({ status: 'signedOut' });
  });
});

describe('support changes', () => {
  it('an email already registered in Firebase gets the same reason as other refusals', () => {
    expect(authFailureReason('auth/email-already-in-use')).toBe('invalidCredentials');
  });

  it('telemetry never carries an invitation token from the path', () => {
    expect(sanitizePath('/en/invite/AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde')).toBe('/en/invite/:redacted');
    expect(sanitizePath('/ar/invite/short')).toBe('/ar/invite/:redacted');
    expect(sanitizePath('/en/signup/agent')).toBe('/en/signup/agent');
  });
});

describe('invitation pages', () => {
  it('send Referrer-Policy: no-referrer as a header, after the baseline rule so it wins', async () => {
    const { default: config } = await import('../../next.config');
    const rules = (await config.headers?.()) ?? [];
    const all = rules.findIndex((rule) => rule.source === '/:path*');
    const invite = rules.findIndex((rule) => rule.source === '/:locale/invite/:token');
    expect(invite).toBeGreaterThan(all);
    expect(rules[invite]!.headers).toEqual([{ key: 'Referrer-Policy', value: 'no-referrer' }]);
  });
});
