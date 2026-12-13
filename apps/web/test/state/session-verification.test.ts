import { describe, expect, it, vi } from 'vitest';
import { createApiFetch, newIdempotencyKey, type SessionHooks } from '../../src/api/client';
import { ApiError } from '../../src/api/errors';
import type { AuthPort } from '../../src/platform/auth';
import { SessionStore } from '../../src/state/session-store';

const BASE = 'https://api.example.test/api/v1';
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const failure = (status: number, code: string) => json(status, { error: { code, message: 'm', request_id: 'r', details: [] } });
const ME = {
  user: { id: 'u1', email: 'a@example.test', phone: null, phone_verified: true, first_name: 'Sample', last_name: 'Agent', preferred_locale: 'en', account_state: 'active', created_at: '2026-11-01T00:00:00Z' },
  roles: ['buyer', 'seller'],
  role_grants: [],
  workspace: { kind: 'buyer', business_available: false },
  organizations: [],
};

class FakeAuth implements AuthPort {
  uid: string | null = 'uid-1';
  private listeners = new Set<(uid: string | null) => void>();
  onUserChanged(listener: (uid: string | null) => void) {
    this.listeners.add(listener);
    queueMicrotask(() => listener(this.uid));
    return () => this.listeners.delete(listener);
  }
  async signIn() {}
  async signOut() {
    this.uid = null;
    for (const listener of this.listeners) listener(null);
  }
  async idToken() {
    return this.uid ? 'token-1' : null;
  }
  async appCheckToken() {
    return null;
  }
}

describe('API wrapper: verification needed', () => {
  const session = (onVerificationRequired: () => void): SessionHooks => ({
    idToken: async () => 'token-1',
    refreshIdToken: async () => 'token-2',
    onVerificationRequired,
  });

  it.each(['VERIFICATION_REQUIRED', 'ROLE_NOT_APPROVED'])('403 %s calls the verification hook; the error still reaches the caller', async (code) => {
    const hook = vi.fn();
    const apiFetch = createApiFetch({ locale: 'en', buildId: 'b1', fetch: async () => failure(403, code), session: session(hook) });
    const response = await apiFetch(new Request(`${BASE}/me/listings`));
    expect(response.status).toBe(403);
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it.each([
    [403, 'FORBIDDEN'],
    [403, 'ACCOUNT_SUSPENDED'],
    [409, 'VERIFICATION_REQUIRED'],
  ])('%s %s does not', async (status, code) => {
    const hook = vi.fn();
    const apiFetch = createApiFetch({ locale: 'en', buildId: 'b1', fetch: async () => failure(status, code), session: session(hook) });
    await apiFetch(new Request(`${BASE}/me/listings`));
    expect(hook).not.toHaveBeenCalled();
  });
});

function setup(...answers: Response[]) {
  const auth = new FakeAuth();
  const fetch = vi.fn(async () => answers.shift() ?? json(200, ME));
  const store = new SessionStore({ auth, baseUrl: BASE, locale: 'en', buildId: 'b1', fetch, retryDelaysMs: [] });
  return { auth, store, fetch };
}

describe('SessionStore: verification needed', () => {
  it('flags it on any call that answers 403 VERIFICATION_REQUIRED, until the page acknowledges it', async () => {
    // Through the store's own client: every call but GET /me answers VERIFICATION_REQUIRED.
    const scripted = new SessionStore({
      auth: new FakeAuth(),
      baseUrl: BASE,
      locale: 'en',
      buildId: 'b1',
      fetch: async (request) => (request.url.endsWith('/me') ? json(200, ME) : failure(403, 'VERIFICATION_REQUIRED')),
      retryDelaysMs: [],
    });
    scripted.start();
    await vi.waitFor(() => expect(scripted.getState().status).toBe('signedIn'));
    expect(scripted.verificationRequired()).toBe(false);
    const changed = vi.fn();
    scripted.subscribe(changed);
    const result = await scripted.api!.GET('/me/documents');
    expect(result.response.status).toBe(403);
    expect(scripted.verificationRequired()).toBe(true);
    expect(changed).toHaveBeenCalled();
    // The session stays.
    expect(scripted.getState().status).toBe('signedIn');
    scripted.acknowledgeVerification();
    expect(scripted.verificationRequired()).toBe(false);
  });

  it('knows the Firebase user ID of the session, and forgets it on sign-out', async () => {
    const { store } = setup();
    expect(store.uid()).toBeNull();
    store.start();
    await vi.waitFor(() => expect(store.uid()).toBe('uid-1'));
    await store.signOut();
    expect(store.uid()).toBeNull();
  });

  it('sends uploads through the session: token, headers, the given fetch and its own timeout', async () => {
    const seen: Request[] = [];
    const { store } = setup();
    store.start();
    await vi.waitFor(() => expect(store.getState().status).toBe('signedIn'));
    const uploadFetch = store.uploadFetch(async (request) => {
      seen.push(request);
      return json(201, {});
    }, 300_000);
    const form = new FormData();
    form.set('doc_type', 'photo_id');
    const response = await uploadFetch!(new Request(`${BASE}/documents`, { method: 'POST', body: form, headers: { 'Idempotency-Key': newIdempotencyKey() } }));
    expect(response.status).toBe(201);
    expect(seen[0]?.headers.get('authorization')).toBe('Bearer token-1');
    expect(seen[0]?.headers.get('x-client')).toBe('web/b1');
    expect(seen[0]?.headers.get('content-type')).toMatch(/^multipart\/form-data; boundary=/);
  });

  it('an upload that takes longer than its timeout fails as a timeout', async () => {
    const { store } = setup();
    store.start();
    await vi.waitFor(() => expect(store.getState().status).toBe('signedIn'));
    const uploadFetch = store.uploadFetch(
      (request) => new Promise((_, reject) => request.signal.addEventListener('abort', () => reject(request.signal.reason))),
      20,
    );
    const sending = uploadFetch!(new Request(`${BASE}/documents`, { method: 'POST', body: new FormData(), headers: { 'Idempotency-Key': 'k' } }));
    await expect(sending).rejects.toMatchObject({ kind: 'timeout' } satisfies Partial<ApiError>);
  });

  it('deletes the guest drafts when a user signs in or signs up, without waiting for them', async () => {
    const auth = new FakeAuth();
    auth.uid = null;
    const clearGuestDrafts = vi.fn(() => new Promise<void>(() => {}));
    const store = new SessionStore({ auth, baseUrl: BASE, locale: 'en', buildId: 'b1', fetch: async () => json(200, ME), retryDelaysMs: [], clearGuestDrafts });
    store.start();
    await vi.waitFor(() => expect(store.getState().status).toBe('signedOut'));
    auth.uid = 'uid-1';
    expect(await store.signIn('a@example.test', 'any', false)).toEqual({ ok: true });
    expect(clearGuestDrafts).toHaveBeenCalledTimes(1);
    store.beginRegistration();
    await store.endRegistration(true);
    expect(clearGuestDrafts).toHaveBeenCalledTimes(2);
    store.beginRegistration();
    await store.endRegistration(false);
    expect(clearGuestDrafts).toHaveBeenCalledTimes(2);
  });

  it('has no upload fetch when sign-in is not configured', () => {
    const store = new SessionStore({ auth: null, baseUrl: null, locale: 'en', buildId: 'b1' });
    expect(store.uploadFetch(async () => json(200, {}), 1000)).toBeNull();
  });
});
