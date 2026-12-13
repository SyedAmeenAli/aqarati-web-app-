import { describe, expect, it, vi } from 'vitest';
import type { AuthPort } from '../../src/platform/auth';
import { SessionStore } from '../../src/state/session-store';

const ME = {
  user: { id: 'u1', email: 'a@example.test', phone: null, phone_verified: true, first_name: 'Sample', last_name: 'Buyer', preferred_locale: 'en', account_state: 'active', created_at: '2026-11-01T00:00:00Z' },
  roles: ['buyer'],
  role_grants: [],
  workspace: { kind: 'buyer', business_available: false },
  organizations: [],
};

function setup() {
  let uid: string | null = 'u1';
  const listeners = new Set<(uid: string | null) => void>();
  const auth: AuthPort = {
    onUserChanged(listener) {
      listeners.add(listener);
      queueMicrotask(() => listener(uid));
      return () => listeners.delete(listener);
    },
    signIn: async () => {},
    signOut: async () => {
      uid = null;
      for (const listener of listeners) listener(null);
    },
    idToken: async () => (uid ? 'token-1' : null),
    appCheckToken: async () => null,
  };
  const cleanup = vi.fn(async () => {});
  const clearDrafts = vi.fn(async () => {});
  const store = new SessionStore({
    auth,
    baseUrl: 'https://api.example.test/api/v1',
    locale: 'en',
    buildId: 'b1',
    fetch: async () => new Response(JSON.stringify(ME), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    cleanups: () => [cleanup],
    clearDrafts,
    retryDelaysMs: [],
  });
  return { store, cleanup, clearDrafts };
}

describe('idle sign-out in the session store', () => {
  it('signs out with the idle reason: query cache and drafts cleared, Firebase signed out', async () => {
    const { store, cleanup, clearDrafts } = setup();
    store.start();
    await vi.waitFor(() => expect(store.getState().status).toBe('signedIn'));
    await store.signOut('idle');
    expect(store.getState()).toEqual({ status: 'signedOut', reason: 'idle' });
    expect(cleanup).toHaveBeenCalledOnce();
    expect(clearDrafts).toHaveBeenCalledOnce();
  });
});
