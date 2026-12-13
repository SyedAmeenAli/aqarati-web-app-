import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// src/platform/push.ts with stand-ins for Firebase Messaging and the browser. deleteToken on a Messaging instance
// that never ran getToken would make the SDK register the worker a second time at its own default scope: the port
// binds the site's scope-"/" registration first, or unsubscribes it directly when the permission is gone.
const sdk = vi.hoisted(() => ({
  calls: [] as string[],
  getToken: vi.fn(async (_m: unknown, options: { serviceWorkerRegistration?: unknown }) => {
    sdk.calls.push(`getToken:${(options.serviceWorkerRegistration as { scope?: string } | undefined)?.scope}`);
    return 'token-1';
  }),
  deleteToken: vi.fn(async () => {
    sdk.calls.push('deleteToken');
    return true;
  }),
}));

vi.mock('@firebase/messaging', () => ({
  isSupported: async () => true,
  getMessaging: () => ({ messaging: true }),
  getToken: sdk.getToken,
  deleteToken: sdk.deleteToken,
}));

const { browserPushPort } = await import('../../src/platform/push');

function browser(permission: NotificationPermission) {
  const unsubscribed: string[] = [];
  const registration = {
    scope: 'https://www.example.test/',
    pushManager: { getSubscription: async () => ({ unsubscribe: async () => (unsubscribed.push('/'), true) }) },
  };
  const register = vi.fn(async (_url: string, options: { scope: string }) => ({ ...registration, scope: `https://www.example.test${options.scope}` }));
  vi.stubGlobal('window', { PushManager: class {}, Notification: class {} });
  vi.stubGlobal('navigator', { serviceWorker: { register, getRegistration: async (scope: string) => (scope === '/' ? registration : undefined) } });
  vi.stubGlobal('Notification', { permission });
  return { register, unsubscribed };
}

describe('browser push port: deleteToken', () => {
  beforeEach(() => {
    sdk.calls.length = 0;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('binds the scope-"/" worker before deleting a token it never fetched (stale marker)', async () => {
    const { register } = browser('granted');
    await browserPushPort('B-key', async () => ({}) as never).deleteToken();
    expect(sdk.calls).toEqual(['getToken:https://www.example.test/', 'deleteToken']);
    expect(register.mock.calls.every(([url, options]) => url === '/firebase-messaging-sw.js' && options.scope === '/')).toBe(true);
  });

  it('unsubscribes the scope-"/" subscription directly when the permission is gone, without the SDK', async () => {
    const { unsubscribed, register } = browser('denied');
    await browserPushPort('B-key', async () => ({}) as never).deleteToken();
    expect(sdk.calls).toEqual([]);
    expect(register).not.toHaveBeenCalled();
    expect(unsubscribed).toEqual(['/']);
  });
});
