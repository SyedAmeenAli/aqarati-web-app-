import { describe, expect, it, vi } from 'vitest';
import { publicConfig } from '../../src/lib/public-config';

const FIREBASE = {
  // A made-up key in the Firebase format, built at run time so no key-shaped text is in the repository.
  FIREBASE_API_KEY: `AIza${'x'.repeat(35)}`,
  FIREBASE_AUTH_DOMAIN: 'aqarati-staging.firebaseapp.com',
  FIREBASE_PROJECT_ID: 'aqarati-staging',
  FIREBASE_CUSTOMER_TENANT_ID: 'customer-a1b2c',
};
const APP_CHECK = {
  APP_CHECK_ENABLED: 'true',
  FIREBASE_APP_ID: '1:123456789012:web:0a1b2c3d4e5f6a7b',
  RECAPTCHA_SITE_KEY: `6Lc${'x'.repeat(37)}`,
};

describe('publicConfig', () => {
  it('reads the public browser settings from the server environment', () => {
    const config = publicConfig({ ...FIREBASE, API_PUBLIC_ORIGIN: 'https://api-staging.example.test', BUILD_ID: 'abc1234', WEB_BUILD_VERSION: '2026.11.181530' });
    expect(config).toEqual({
      apiBaseUrl: 'https://api-staging.example.test/api/v1',
      buildId: 'abc1234',
      buildVersion: '2026.11.181530',
      firebase: {
        apiKey: FIREBASE.FIREBASE_API_KEY,
        authDomain: 'aqarati-staging.firebaseapp.com',
        projectId: 'aqarati-staging',
        tenantId: 'customer-a1b2c',
        appCheck: null,
      },
    });
  });

  it('has no sign-in when a Firebase setting is missing or malformed, and names it without its value', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const [name, value] of [
      ['FIREBASE_API_KEY', undefined],
      ['FIREBASE_API_KEY', 'not-a-key'],
      ['FIREBASE_AUTH_DOMAIN', 'https://evil.example/x'],
      ['FIREBASE_PROJECT_ID', ''],
      ['FIREBASE_CUSTOMER_TENANT_ID', 'a b'],
    ] as const) {
      expect(publicConfig({ ...FIREBASE, API_PUBLIC_ORIGIN: 'https://api.example.test', [name]: value }).firebase, name).toBeNull();
    }
    expect(warn).toHaveBeenCalled();
    expect(warn.mock.calls.flat().join(' ')).not.toContain('not-a-key');
    warn.mockRestore();
  });

  it('has no sign-in without the API origin', () => {
    const config = publicConfig({ ...FIREBASE });
    expect(config.apiBaseUrl).toBeNull();
    expect(config.firebase).toBeNull();
  });

  it('falls back to a local build and version 0', () => {
    expect(publicConfig({})).toMatchObject({ buildId: 'local', buildVersion: '0', apiBaseUrl: null, firebase: null });
  });

  it('turns App Check on only when it is enabled and both its values are valid', () => {
    const base = { ...FIREBASE, API_PUBLIC_ORIGIN: 'https://api.example.test' };
    expect(publicConfig({ ...base, ...APP_CHECK }).firebase?.appCheck).toEqual({
      appId: APP_CHECK.FIREBASE_APP_ID,
      siteKey: APP_CHECK.RECAPTCHA_SITE_KEY,
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(publicConfig({ ...base, ...APP_CHECK, APP_CHECK_ENABLED: 'false' }).firebase?.appCheck).toBeNull();
    expect(publicConfig({ ...base, ...APP_CHECK, RECAPTCHA_SITE_KEY: '' }).firebase?.appCheck).toBeNull();
    expect(publicConfig({ ...base, ...APP_CHECK, FIREBASE_APP_ID: 'x' }).firebase?.appCheck).toBeNull();
    // A broken App Check setting never takes sign-in down with it.
    expect(publicConfig({ ...base, ...APP_CHECK, RECAPTCHA_SITE_KEY: '' }).firebase?.apiKey).toBe(FIREBASE.FIREBASE_API_KEY);
    warn.mockRestore();
  });
});

describe('mapsBrowserKey', () => {
  it('is the browser Maps key when it has the key format, else null (the page shows the place as text)', async () => {
    const { mapsBrowserKey } = await import('../../src/lib/public-config');
    const key = `AIza${'m'.repeat(35)}`;
    expect(mapsBrowserKey({ GOOGLE_MAPS_BROWSER_KEY: key })).toBe(key);
    expect(mapsBrowserKey({})).toBeNull();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(mapsBrowserKey({ GOOGLE_MAPS_BROWSER_KEY: 'x"><script>' })).toBeNull();
    expect(warn.mock.calls.flat().join(' ')).not.toContain('script');
    warn.mockRestore();
  });
});

describe('mediaPublicOrigin', () => {
  it('is MEDIA_PUBLIC_ORIGIN when it is an https origin, else null', async () => {
    const { mediaPublicOrigin } = await import('../../src/lib/public-config');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(mediaPublicOrigin({ MEDIA_PUBLIC_ORIGIN: 'https://media.example.test' })).toBe('https://media.example.test');
    expect(mediaPublicOrigin({ MEDIA_PUBLIC_ORIGIN: 'http://media.example.test' })).toBeNull();
    expect(mediaPublicOrigin({ MEDIA_PUBLIC_ORIGIN: 'https://media.example.test/x' })).toBeNull();
    expect(mediaPublicOrigin({})).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.flat().join(' ')).not.toContain('media.example.test');
    warn.mockRestore();
  });
});
