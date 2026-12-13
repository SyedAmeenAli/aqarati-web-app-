import { describe, expect, it, vi } from 'vitest';
import { socialMode, socialResultKind, type AccountPort, type AuthPort, type SocialPort, type SocialResult } from '../../src/platform/auth';
import { SessionStore } from '../../src/state/session-store';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string) => json(status, { error: { code, message: 'm', request_id: 'r', details: [] } });
const me = (account_state: string) => ({
  user: { id: 'u1', email: 'a@example.test', phone: '+96891234567', phone_verified: true, first_name: 'Sample', last_name: 'Person', preferred_locale: 'en', account_state, created_at: '2026-12-01T00:00:00Z' },
  roles: ['buyer'],
  role_grants: [],
  workspace: { kind: 'buyer', business_available: false },
  organizations: [],
});

/** Firebase stand-in: a Google or Apple sign-in signs the user in, as the SDK does. */
function fakeAuth(result: SocialResult, { redirect = null as SocialResult | null } = {}) {
  const listeners = new Set<(uid: string | null) => void>();
  let uid: string | null = null;
  const set = (next: string | null) => {
    uid = next;
    for (const listener of listeners) listener(next);
  };
  const port: AuthPort & AccountPort & SocialPort & { signOuts: number; deletes: number; links: number; linkWorks: boolean } = {
    signOuts: 0,
    deletes: 0,
    links: 0,
    linkWorks: true,
    onUserChanged(listener) {
      listeners.add(listener);
      queueMicrotask(() => listener(uid));
      return () => listeners.delete(listener);
    },
    signIn: async () => set('u1'),
    signOut: async () => {
      port.signOuts++;
      set(null);
    },
    idToken: async () => (uid ? 'token' : null),
    appCheckToken: async () => null,
    createAccount: async () => set('u-new'),
    sendEmailVerification: async () => {},
    deleteCurrentUser: async () => {
      port.deletes++;
      set(null);
    },
    sendPasswordReset: async () => {},
    signInWith: async (_provider, mode) => {
      if (mode === 'redirect') return { kind: 'redirecting' };
      if (result.kind === 'signedIn') set('u-social');
      return result;
    },
    redirectPending: () => redirect !== null,
    redirectResult: async () => {
      if (!redirect) return null;
      if (redirect.kind === 'signedIn') set('u-social');
      return { ...redirect, provider: 'apple' as const };
    },
    linkPending: async () => {
      port.links++;
      return port.linkWorks;
    },
    forgetPending: () => {},
  };
  return port;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const SIGNED_IN: SocialResult = { kind: 'signedIn', firstName: 'Sara', lastName: 'Al Balushi' };

function setup(result: SocialResult, meAnswer: () => Response, options: { redirect?: SocialResult | null } = {}) {
  const auth = fakeAuth(result, { redirect: options.redirect ?? null });
  const fetch = vi.fn(async (request: Request) => (request.url.endsWith('/me') ? meAnswer() : failure(404, 'NOT_FOUND')));
  const store = new SessionStore({ auth, social: auth, account: auth, baseUrl: 'https://api.example.test/api/v1', locale: 'en', buildId: 'b1', fetch, retryDelaysMs: [] });
  store.start();
  return { auth, fetch, store };
}

describe('Google and Apple sign-in outcomes (as on mobile)', () => {
  it('an active account goes home, signed in', async () => {
    const { store } = setup(SIGNED_IN, () => json(200, me('active')));
    await tick();
    expect(await store.socialSignIn('google', 'popup')).toBe('home');
    expect(store.getState()).toMatchObject({ status: 'signedIn', me: { user: { account_state: 'active' } } });
  });

  it('an account waiting for its phone code goes to the code step', async () => {
    const { store } = setup(SIGNED_IN, () => json(200, me('otp_pending')));
    expect(await store.socialSignIn('apple', 'popup')).toBe('otp');
  });

  it('a locked account says so', async () => {
    const { store } = setup(SIGNED_IN, () => json(200, me('locked')));
    expect(await store.socialSignIn('google', 'popup')).toBe('locked');
  });

  it('no account yet: the short end-user sign-up with the names filled in, the Firebase user kept and never signed out by GET /me', async () => {
    const { store, auth, fetch } = setup(SIGNED_IN, () => failure(401, 'UNAUTHENTICATED'));
    await tick();
    expect(await store.socialSignIn('google', 'popup')).toBe('signup');
    await tick();
    expect(store.socialSignup()).toEqual({ provider: 'google', firstName: 'Sara', lastName: 'Al Balushi' });
    expect(auth.signOuts).toBe(0);
    // One probe only: the session's own GET /me (which would sign out on 401) waits for the sign-up.
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('leaving the short sign-up removes the half-made Firebase user', async () => {
    const { store, auth } = setup(SIGNED_IN, () => failure(401, 'UNAUTHENTICATED'));
    await store.socialSignIn('apple', 'popup');
    await store.abandonSocialSignup();
    expect(auth.deletes).toBe(1);
    expect(store.socialSignup()).toBeNull();
    expect(store.getState()).toMatchObject({ status: 'signedOut' });
  });

  it('an email that has a password account asks for the password once, then links the provider', async () => {
    const { store, auth } = setup({ kind: 'accountExists', email: 'a@example.test' }, () => json(200, me('active')));
    expect(await store.socialSignIn('google', 'popup')).toBe('link');
    expect(store.pendingLink()).toEqual({ provider: 'google', email: 'a@example.test' });
    expect(await store.signIn('a@example.test', 'pw', false)).toEqual({ ok: true });
    expect(await store.linkSocial()).toBe(true);
    expect(auth.links).toBe(1);
    expect(store.pendingLink()).toBeNull();
  });

  it('a link that fails leaves the person signed in and says so (false)', async () => {
    const { store, auth } = setup({ kind: 'accountExists', email: null }, () => json(200, me('active')));
    auth.linkWorks = false;
    await store.socialSignIn('apple', 'popup');
    await store.signIn('a@example.test', 'pw', false);
    expect(await store.linkSocial()).toBe(false);
    expect(store.getState()).toMatchObject({ status: 'signedIn' });
  });

  it.each([['cancelled'], ['network'], ['unavailable'], ['failed']] as const)('a %s provider sign-in is passed on and reads no account', async (kind) => {
    const { store, fetch } = setup({ kind }, () => json(200, me('active')));
    expect(await store.socialSignIn('google', 'popup')).toBe(kind);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('an API that fails after the provider sign-in signs the Firebase user out: network or failed', async () => {
    const down = setup(SIGNED_IN, () => {
      throw new TypeError('offline');
    });
    expect(await down.store.socialSignIn('google', 'popup')).toBe('network');
    expect(down.auth.signOuts).toBeGreaterThan(0);
    const broken = setup(SIGNED_IN, () => failure(500, 'INTERNAL'));
    expect(await broken.store.socialSignIn('google', 'popup')).toBe('failed');
    expect(broken.auth.signOuts).toBeGreaterThan(0);
  });

  it('a closed account is signed out and fails', async () => {
    const { store, auth } = setup(SIGNED_IN, () => json(200, me('deleted')));
    expect(await store.socialSignIn('google', 'popup')).toBe('failed');
    expect(auth.signOuts).toBeGreaterThan(0);
  });

  it('a second sign-in while one runs is busy', async () => {
    const { store } = setup(SIGNED_IN, () => json(200, me('active')));
    const first = store.socialSignIn('google', 'popup');
    expect(await store.socialSignIn('apple', 'popup')).toBe('busy');
    expect(await first).toBe('home');
  });
});

describe('Redirect sign-in (mobile browsers)', () => {
  it('starting it leaves the page (redirecting)', async () => {
    const { store } = setup(SIGNED_IN, () => json(200, me('active')));
    expect(await store.socialSignIn('apple', 'redirect')).toBe('redirecting');
  });

  it('on the way back, the result is read once and GET /me of the session never signs the new user out', async () => {
    const { store, auth, fetch } = setup(SIGNED_IN, () => failure(401, 'UNAUTHENTICATED'), { redirect: SIGNED_IN });
    await tick();
    expect(await store.resumeSocial()).toBe('signup');
    expect(store.socialSignup()).toMatchObject({ provider: 'apple' });
    expect(auth.signOuts).toBe(0);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('a page that was not opened by a redirect has nothing to resume', async () => {
    const { store } = setup(SIGNED_IN, () => json(200, me('active')));
    expect(await store.resumeSocial()).toBeNull();
  });
});

describe('Popup or redirect', () => {
  const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

  it('uses a popup on desktop and a redirect on phones, tablets and iOS Safari', () => {
    expect(socialMode(CHROME, 0)).toBe('popup');
    expect(socialMode(IPAD, 0)).toBe('popup');
    expect(socialMode(IPHONE, 5)).toBe('redirect');
    expect(socialMode(ANDROID, 5)).toBe('redirect');
    // iPadOS Safari says Macintosh: its touch points give it away.
    expect(socialMode(IPAD, 5)).toBe('redirect');
  });

  it('maps Firebase answers to the outcomes', () => {
    expect(socialResultKind('auth/popup-closed-by-user')).toBe('cancelled');
    expect(socialResultKind('auth/cancelled-popup-request')).toBe('cancelled');
    expect(socialResultKind('auth/user-cancelled')).toBe('cancelled');
    expect(socialResultKind('auth/network-request-failed')).toBe('network');
    expect(socialResultKind('auth/operation-not-allowed')).toBe('unavailable');
    expect(socialResultKind('auth/unauthorized-domain')).toBe('unavailable');
    expect(socialResultKind('auth/popup-blocked')).toBe('failed');
    expect(socialResultKind('auth/internal-error')).toBe('failed');
  });
});
