import { describe, expect, it, vi } from 'vitest';
import config from '../../next.config';
import { config as proxyConfig } from '../../proxy';
import { publicConfig } from '../../src/lib/public-config';

// Web push settings (T329): public values read at request time, like the other Firebase settings.
const FIREBASE = {
  API_PUBLIC_ORIGIN: 'https://api-staging.example.test',
  FIREBASE_API_KEY: `AIza${'x'.repeat(35)}`,
  FIREBASE_AUTH_DOMAIN: 'aqarati-staging.firebaseapp.com',
  FIREBASE_PROJECT_ID: 'aqarati-staging',
  FIREBASE_CUSTOMER_TENANT_ID: 'customer-a1b2c',
};
// A made-up key in the VAPID format (65-byte P-256 point, base64url), built at run time.
const VAPID = `B${'x'.repeat(86)}`;
const PUSH = { FCM_VAPID_PUBLIC_KEY: VAPID, FIREBASE_APP_ID: '1:123456789012:web:0a1b2c3d4e5f6a7b', FIREBASE_MESSAGING_SENDER_ID: '123456789012' };

describe('publicConfig: web push', () => {
  it('turns push on with the VAPID key, app ID and sender ID', () => {
    expect(publicConfig({ ...FIREBASE, ...PUSH }).firebase?.push).toEqual({
      vapidKey: VAPID,
      appId: PUSH.FIREBASE_APP_ID,
      messagingSenderId: '123456789012',
    });
  });

  it('keeps push off when a value is missing or malformed, naming it without its value', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const [name, value] of [
      ['FCM_VAPID_PUBLIC_KEY', undefined],
      ['FCM_VAPID_PUBLIC_KEY', 'short-key'],
      ['FCM_VAPID_PUBLIC_KEY', `B${'x'.repeat(85)}=`],
      ['FIREBASE_APP_ID', '1:123:ios:abc'],
      ['FIREBASE_MESSAGING_SENDER_ID', 'abc'],
    ] as const) {
      expect(publicConfig({ ...FIREBASE, ...PUSH, [name]: value }).firebase?.push, name).toBeUndefined();
    }
    expect(warn.mock.calls.flat().join(' ')).not.toContain('short-key');
    warn.mockRestore();
  });

  it('has no push without sign-in', () => {
    expect(publicConfig({ ...PUSH, API_PUBLIC_ORIGIN: FIREBASE.API_PUBLIC_ORIGIN }).firebase).toBeNull();
  });

  it('does not turn App Check on by itself', () => {
    expect(publicConfig({ ...FIREBASE, ...PUSH }).firebase?.appCheck).toBeNull();
  });
});

describe('service worker file', () => {
  const matches = (path: string) => proxyConfig.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));

  it('is served at the site root without the locale redirect', () => {
    expect(matches('/firebase-messaging-sw.js')).toBe(false);
    expect(matches('/en/firebase-messaging-sw.js')).toBe(true);
    expect(matches('/firebase-messaging-sw.js.map')).toBe(true);
  });

  it('is never kept stale and runs under its own strict policy', async () => {
    const rules = (await config.headers?.()) ?? [];
    const rule = rules.find((entry) => entry.source === '/firebase-messaging-sw.js');
    const headers = new Map(rule?.headers.map(({ key, value }) => [key.toLowerCase(), value]));
    expect(headers.get('cache-control')).toBe('no-cache');
    const csp = headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('unsafe');
  });
});
