import { beforeEach, describe, expect, it, vi } from 'vitest';

// Google and Apple on the real Firebase SDK (T365): initializeAuth sets no popup/redirect resolver, so every popup
// and redirect call must pass the browser one, or Firebase refuses it (auth/argument-error, "Something went wrong").
// The end-to-end tests use the provider stand-in and never reach these calls.

const resolver = { name: 'browserPopupRedirectResolver' };
const calls: { fn: string; args: unknown[] }[] = [];
const user = { displayName: 'Sara Al Balushi' };

vi.mock('@firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('@firebase/auth', () => {
  class GoogleAuthProvider {
    static credentialFromError = () => null;
  }
  class OAuthProvider {
    static credentialFromError = () => null;
    addScope() {}
  }
  const record =
    (fn: string, result: unknown = undefined) =>
    async (...args: unknown[]) => {
      calls.push({ fn, args });
      return result;
    };
  return {
    initializeAuth: () => ({ tenantId: null }),
    browserSessionPersistence: {},
    indexedDBLocalPersistence: {},
    browserPopupRedirectResolver: resolver,
    GoogleAuthProvider,
    OAuthProvider,
    setPersistence: record('setPersistence'),
    signInWithPopup: record('signInWithPopup', { user }),
    signInWithRedirect: record('signInWithRedirect'),
    getRedirectResult: record('getRedirectResult', { user }),
    getAdditionalUserInfo: () => ({ profile: { given_name: 'Sara', family_name: 'Al Balushi' } }),
  };
});

const store = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

const { firebaseAuthPort } = await import('../../src/platform/firebase');

const port = () =>
  firebaseAuthPort({ apiKey: 'AIza-test', authDomain: 'www.example.test', projectId: 'aqarati-test', tenantId: 'customer-test', appCheck: null });

describe('social sign-in passes the browser popup/redirect resolver', () => {
  beforeEach(() => {
    calls.length = 0;
    store.clear();
  });

  it('popup (desktop)', async () => {
    await expect(port().signInWith('google', 'popup')).resolves.toEqual({ kind: 'signedIn', firstName: 'Sara', lastName: 'Al Balushi' });
    const popup = calls.find((c) => c.fn === 'signInWithPopup');
    expect(popup?.args[2]).toBe(resolver);
  });

  it('redirect (phones, iOS Safari), then the result back on the page', async () => {
    const social = port();
    await expect(social.signInWith('apple', 'redirect')).resolves.toEqual({ kind: 'redirecting' });
    expect(calls.find((c) => c.fn === 'signInWithRedirect')?.args[2]).toBe(resolver);
    await expect(social.redirectResult()).resolves.toMatchObject({ kind: 'signedIn', provider: 'apple' });
    expect(calls.find((c) => c.fn === 'getRedirectResult')?.args[1]).toBe(resolver);
  });
});
