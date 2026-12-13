import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import config from '../next.config';
import { authForwardTarget, proxyWithGate } from '../proxy';
import { contentSecurityPolicy } from '../src/lib/csp';
import { publicConfig } from '../src/lib/public-config';

// Google and Apple sign-in (T365): the popup needs a looser opener policy on the sign-in and sign-up pages only,
// and the iPhone redirect needs Firebase's auth pages on our own host (/__/auth/*, /__/firebase/*).

const FIREBASE = {
  API_PUBLIC_ORIGIN: 'https://api.example.test',
  FIREBASE_API_KEY: `AIza${'x'.repeat(35)}`,
  FIREBASE_PROJECT_ID: 'aqarati-e2e',
  FIREBASE_CUSTOMER_TENANT_ID: 'customer-a1b2c',
};

/** The headers next.config.ts sends on a path, matched as Next.js does: every matching rule, the last one winning per header. */
async function headersFor(path: string) {
  const rules = (await config.headers?.()) ?? [];
  const result = new Map<string, string>();
  for (const rule of rules) {
    if (getPathMatch(rule.source)(path)) for (const { key, value } of rule.headers) result.set(key.toLowerCase(), value);
  }
  return result;
}

describe('Cross-Origin-Opener-Policy', () => {
  it('allows the sign-in popup on the sign-in and sign-up pages, in both languages', async () => {
    for (const path of ['/en/sign-in', '/ar/sign-in', '/en/signup', '/ar/signup', '/en/signup/user-to-shop', '/ar/signup/agent']) {
      expect((await headersFor(path)).get('cross-origin-opener-policy'), path).toBe('same-origin-allow-popups');
    }
  });

  it('keeps same-origin on every other page', async () => {
    for (const path of ['/', '/en', '/ar/professionals', '/en/account', '/en/sign-in-help', '/fr/sign-in', '/en/forgot']) {
      expect((await headersFor(path)).get('cross-origin-opener-policy'), path).toBe('same-origin');
    }
  });
});

describe('Headers of the forwarded Firebase auth pages', () => {
  const BASELINE = {
    'strict-transport-security': 'max-age=31536000; includeSubDomains; preload',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), payment=(), geolocation=(self)',
  };

  it('/__/auth/* and /__/firebase/* may be framed by our own pages and have no opener policy of their own', async () => {
    for (const path of ['/__/auth/handler', '/__/auth/iframe', '/__/auth/iframe.js', '/__/firebase/init.json']) {
      const headers = await headersFor(path);
      expect(headers.get('x-frame-options'), path).toBe('SAMEORIGIN');
      // unsafe-none is the browser's default: the same as sending no opener policy.
      expect(headers.get('cross-origin-opener-policy'), path).toBe('unsafe-none');
      for (const [key, value] of Object.entries(BASELINE)) expect(headers.get(key), `${path} ${key}`).toBe(value);
    }
  });

  it('every other page still sends DENY and same-origin', async () => {
    for (const path of ['/', '/en', '/ar/professionals', '/__/other/x', '/en/__/auth/handler', '/__/authx/handler']) {
      const headers = await headersFor(path);
      expect(headers.get('x-frame-options'), path).toBe('DENY');
      expect(headers.get('cross-origin-opener-policy'), path).toBe('same-origin');
    }
  });
});

describe('Firebase auth pages on our own host', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('forwards only /__/auth/* and /__/firebase/* to the project\'s firebaseapp.com host', () => {
    expect(authForwardTarget('/__/auth/handler', '?apiKey=k', 'aqarati-e2e')?.href).toBe('https://aqarati-e2e.firebaseapp.com/__/auth/handler?apiKey=k');
    expect(authForwardTarget('/__/auth/iframe.js', '', 'aqarati-e2e')?.href).toBe('https://aqarati-e2e.firebaseapp.com/__/auth/iframe.js');
    expect(authForwardTarget('/__/firebase/init.json', '', 'aqarati-e2e')?.href).toBe('https://aqarati-e2e.firebaseapp.com/__/firebase/init.json');
    for (const path of ['/__/auth', '/__/authx/handler', '/__/other/x', '/en/__/auth/handler', '/__/firebase', '/api/__/auth/handler']) {
      expect(authForwardTarget(path, '', 'aqarati-e2e'), path).toBeNull();
    }
    // Without a configured project nothing is forwarded.
    expect(authForwardTarget('/__/auth/handler', '', undefined)).toBeNull();
  });

  it('the proxy rewrites those paths to Firebase, and sends anything else on as before', async () => {
    for (const [name, value] of Object.entries({ ...FIREBASE, FIREBASE_AUTH_DOMAIN: 'www.example.test' })) vi.stubEnv(name, value);
    const proxy = proxyWithGate(async () => ({ kind: 'pass' }));
    const forwarded = await proxy(new NextRequest(new URL('https://www.example.test/__/auth/handler?x=1')));
    expect(forwarded.headers.get('x-middleware-rewrite')).toBe('https://aqarati-e2e.firebaseapp.com/__/auth/handler?x=1');
    const other = await proxy(new NextRequest(new URL('https://www.example.test/__/other')));
    expect(other.headers.get('x-middleware-rewrite')).toBeNull();
    expect(other.status).toBe(307);
  });

  it('forwards the request to Firebase without our cookies, keeping the other headers and the query', async () => {
    for (const [name, value] of Object.entries({ ...FIREBASE, FIREBASE_AUTH_DOMAIN: 'www.example.test' })) vi.stubEnv(name, value);
    const proxy = proxyWithGate(async () => ({ kind: 'pass' }));
    for (const path of ['/__/auth/handler?apiKey=k&eventId=1', '/__/firebase/init.json?v=2']) {
      const request = new NextRequest(new URL(`https://www.example.test${path}`), { headers: { cookie: 'aqarati_locale=ar; other=1', 'accept-language': 'ar', 'user-agent': 'e2e' } });
      const response = await proxy(request);
      expect(response.headers.get('x-middleware-rewrite'), path).toBe(`https://aqarati-e2e.firebaseapp.com${path}`);
      // Next.js sends upstream exactly the headers named here (x-middleware-override-headers), with these values.
      const sent = (response.headers.get('x-middleware-override-headers') ?? '').split(',').map((name) => name.trim());
      expect(sent, path).not.toContain('cookie');
      expect(response.headers.get('x-middleware-request-cookie'), path).toBeNull();
      expect(sent).toEqual(expect.arrayContaining(['accept-language', 'user-agent']));
      expect(response.headers.get('x-middleware-request-accept-language')).toBe('ar');
      expect(response.headers.get('x-middleware-request-user-agent')).toBe('e2e');
    }
  });

  it('accepts our own web host as the Firebase auth domain', () => {
    expect(publicConfig({ ...FIREBASE, FIREBASE_AUTH_DOMAIN: 'www-staging.example.test' }).firebase?.authDomain).toBe('www-staging.example.test');
  });

  it('with our own host as the auth domain, frame-src gains our own site and nothing else', () => {
    const before = contentSecurityPolicy({ nonce: 'n', appEnv: 'staging' });
    const after = contentSecurityPolicy({ nonce: 'n', appEnv: 'staging', authDomain: 'www-staging.example.test' });
    const frameSrc = (policy: string) => policy.split('; ').find((directive) => directive.startsWith('frame-src'));
    expect(frameSrc(after)).toBe(`${frameSrc(before)} https://www-staging.example.test`);
    expect(after.replace(' https://www-staging.example.test', '')).toBe(before);
  });
});
