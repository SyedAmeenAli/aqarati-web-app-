import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { config, proxy, proxyWithGate } from '../proxy';
import type { GateResult } from '../src/features/properties/gate';

const request = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(new URL(path, 'https://www.example.test'), { headers });

afterEach(() => vi.unstubAllEnvs());

const proxyWith = (path: string, result: GateResult, headers: Record<string, string> = {}) =>
  proxyWithGate(async () => result)(request(path, headers));

describe('proxy: locale redirect', () => {
  it('sends / with Accept-Language ar to /ar', async () => {
    const response = await proxy(request('/', { 'accept-language': 'ar-OM,ar;q=0.9,en;q=0.5' }));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('https://www.example.test/ar');
    expect(response.headers.get('vary')).toBe('Accept-Language, Cookie');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it('prefers the saved NEXT_LOCALE choice', async () => {
    const response = await proxy(request('/', { 'accept-language': 'ar', cookie: 'NEXT_LOCALE=en' }));
    expect(response.headers.get('location')).toBe('https://www.example.test/en');
  });

  it('puts a path without a locale under the preferred locale and keeps the query', async () => {
    const response = await proxy(request('/properties?type=rent', { 'accept-language': 'en' }));
    expect(response.headers.get('location')).toBe('https://www.example.test/en/properties?type=rent');
  });
});

describe('proxy: localized pages', () => {
  it('passes /ar through with a nonce CSP on the request and the response', async () => {
    const response = await proxy(request('/ar'));
    expect(response.status).toBe(200);
    const csp = response.headers.get('content-security-policy') ?? '';
    const nonce = /'nonce-([A-Za-z0-9+/=]+)'/.exec(csp)?.[1];
    expect(nonce).toBeDefined();
    expect(response.headers.get('x-middleware-request-content-security-policy')).toBe(csp);
  });

  it('uses a new nonce for every response', async () => {
    const first = (await proxy(request('/en'))).headers.get('content-security-policy');
    const second = (await proxy(request('/en'))).headers.get('content-security-policy');
    expect(first).not.toBe(second);
  });

  it('allows the Firebase auth domain in frame-src only when sign-in is configured', async () => {
    const frameSrc = async () => /frame-src ([^;]+)/.exec((await proxy(request('/en'))).headers.get('content-security-policy') ?? '')?.[1];
    expect(await frameSrc()).toBe('https://www.google.com/recaptcha/');
    vi.stubEnv('API_PUBLIC_ORIGIN', 'https://api.example.test');
    vi.stubEnv('FIREBASE_API_KEY', `AIza${'x'.repeat(35)}`);
    vi.stubEnv('FIREBASE_AUTH_DOMAIN', 'aqarati-staging.firebaseapp.com');
    vi.stubEnv('FIREBASE_PROJECT_ID', 'aqarati-staging');
    vi.stubEnv('FIREBASE_CUSTOMER_TENANT_ID', 'customer-a1b2c');
    expect(await frameSrc()).toBe('https://www.google.com/recaptcha/ https://aqarati-staging.firebaseapp.com');
    // A malformed value turns sign-in off; it never breaks the pages.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubEnv('FIREBASE_AUTH_DOMAIN', "x.test 'unsafe-inline'");
    expect((await proxy(request('/en'))).status).toBe(200);
    expect(await frameSrc()).toBe('https://www.google.com/recaptcha/');
  });

  it('marks every page noindex outside production', async () => {
    vi.stubEnv('APP_ENV', 'staging');
    expect((await proxy(request('/en'))).headers.get('x-robots-tag')).toBe('noindex, nofollow');
    vi.stubEnv('APP_ENV', 'production');
    expect((await proxy(request('/en'))).headers.get('x-robots-tag')).toBeNull();
  });
});

describe('proxy: methods', () => {
  it('answers 405 to anything but GET and HEAD on pages', async () => {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const response = await proxy(new NextRequest(new URL('/en', 'https://www.example.test'), { method }));
      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe('GET, HEAD');
    }
    expect((await proxy(new NextRequest(new URL('/en', 'https://www.example.test'), { method: 'HEAD' }))).status).toBe(200);
  });
});

describe('proxy: matcher', () => {
  const matches = (path: string) => config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));

  it('skips build files, infrastructure routes and static files', () => {
    for (const path of ['/_next/static/x.js', '/healthz', '/_telemetry', '/robots.txt', '/favicon.ico', '/brand/a.svg', '/fonts/a.ttf']) {
      expect(matches(path), path).toBe(false);
    }
    for (const path of ['/', '/en', '/ar/properties', '/healthz/x', '/favicon.ico.html']) {
      expect(matches(path), path).toBe(true);
    }
  });
});

describe('proxy: cookies', () => {
  it('never sets a cookie', async () => {
    for (const path of ['/', '/en', '/ar/x', '/properties']) {
      const response = await proxy(request(path, { 'accept-language': 'ar', cookie: 'NEXT_LOCALE=ar' }));
      expect(response.headers.get('set-cookie')).toBeNull();
    }
  });
});

describe('proxy: cache rules per page group', () => {
  it('lets the CDN keep public pages for one TTL (HTML_TTL_SECONDS, default 300)', async () => {
    expect((await proxy(request('/en'))).headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=300');
    vi.stubEnv('HTML_TTL_SECONDS', '120');
    expect((await proxy(request('/ar/properties'))).headers.get('cache-control')).toBe('public, s-maxage=120, stale-while-revalidate=120');
  });

  it('keeps the Loan Calculator and legal pages for a day', async () => {
    expect((await proxy(request('/en/loan-calculator'))).headers.get('cache-control')).toBe('public, s-maxage=86400');
    expect((await proxy(request('/ar/legal/privacy'))).headers.get('cache-control')).toBe('public, s-maxage=86400');
  });

  it('never lets the CDN keep client-router data (RSC) of a public page', async () => {
    expect((await proxy(request('/en', { rsc: '1' }))).headers.get('cache-control')).toBe('private, no-store');
    expect((await proxy(request('/en?_rsc=abc12'))).headers.get('cache-control')).toBe('private, no-store');
  });

  it('never lets the CDN keep a results page with a parameter it drops (its redirect would loop under the clean key)', async () => {
    const pub = 'public, s-maxage=300, stale-while-revalidate=300';
    expect((await proxy(request('/en/properties?category=residential&utm_source=x'))).headers.get('cache-control')).toBe('private, no-store');
    expect((await proxy(request('/ar/properties?page=2'))).headers.get('cache-control')).toBe('private, no-store');
    // Known parameters, valid or not, are in the CDN's key: those pages and redirects keep the public header.
    expect((await proxy(request('/en/properties?category=residential&beds=3&view=map'))).headers.get('cache-control')).toBe(pub);
    expect((await proxy(request('/en/properties?category=boats'))).headers.get('cache-control')).toBe(pub);
    // Other public pages ignore campaign parameters and serve the same page: unchanged.
    expect((await proxy(request('/en/brokers?utm_source=x'))).headers.get('cache-control')).toBe(pub);
  });

  it('never stores auth, account and workspace pages', async () => {
    for (const path of ['/en/sign-in', '/ar/signup/agent', '/en/account', '/en/verification', '/ar/workspace', '/en/invite/x']) {
      expect((await proxy(request(path))).headers.get('cache-control'), path).toBe('private, no-store');
    }
  });
});

describe('proxy: reporting', () => {
  it('names the csp reporting endpoint and reports Trusted Types without enforcing them', async () => {
    const response = await proxy(request('/en'));
    expect(response.headers.get('reporting-endpoints')).toBe('csp="/_telemetry"');
    expect(response.headers.get('content-security-policy')).toMatch(/; report-to csp$/);
    expect(response.headers.get('content-security-policy-report-only')).toBe("require-trusted-types-for 'script'; report-to csp");
  });
});

describe('proxy: manifest', () => {
  it('leaves the web app manifest alone', () => {
    const matches = (path: string) => config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));
    expect(matches('/manifest.webmanifest')).toBe(false);
  });
});

describe('proxy: Trusted Types policy file', () => {
  it('leaves /trusted-types.js alone', () => {
    const matches = (path: string) => config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));
    expect(matches('/trusted-types.js')).toBe(false);
    expect(matches('/en/trusted-types.js')).toBe(true);
  });
});

describe('proxy: listing detail', () => {
  const ID = '0192f3a1-7b2c-7d4e-9f10-000000000101';

  it('answers 301 with the public cache header for a wrong slug', async () => {
    const response = await proxyWith(`/en/properties/${ID}/old`, { kind: 'redirect', location: `/en/properties/${ID}/villa` });
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(`https://www.example.test/en/properties/${ID}/villa`);
    expect(response.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=300');
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('keeps the query, and uses WEB_PUBLIC_ORIGIN when it is set', async () => {
    const redirect = { kind: 'redirect', location: `/en/properties/${ID}/villa` } as const;
    const query = await proxyWith(`/en/properties/${ID}/old?utm_source=x`, redirect, { host: 'evil.example' });
    expect(query.headers.get('location')).toBe(`https://www.example.test/en/properties/${ID}/villa?utm_source=x`);
    vi.stubEnv('WEB_PUBLIC_ORIGIN', 'https://www.aqarati.example');
    const absolute = await proxyWith(`/en/properties/${ID}/old`, redirect, { host: 'evil.example' });
    expect(absolute.headers.get('location')).toBe(`https://www.aqarati.example/en/properties/${ID}/villa`);
  });

  it('answers 410 for an expired listing and tells the page in a header with the CSP', async () => {
    const response = await proxyWith(`/ar/properties/${ID}/x`, { kind: 'gone', gone: { category: 'residential', listingType: 'rent' } });
    expect(response.status).toBe(410);
    expect(response.headers.get('x-middleware-request-x-aqarati-listing-gone')).toBe('gone;category=residential;listing_type=rent');
    expect(response.headers.get('content-security-policy')).toMatch(/'nonce-/);
    expect(response.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=300');
  });

  it('always overwrites a gone header the visitor sent', async () => {
    const response = await proxyWith(`/en/properties/${ID}/x`, { kind: 'pass' }, { 'x-aqarati-listing-gone': 'gone;category=residential;listing_type=rent' });
    expect(response.status).toBe(200);
    expect(response.headers.get('x-middleware-request-x-aqarati-listing-gone')).toBe('');
  });

  it('never checks client-router (RSC) requests: the page handles them', async () => {
    const gate = vi.fn(async () => ({ kind: 'gone' as const, gone: { category: null, listingType: null } }));
    const response = await proxyWithGate(gate)(request(`/en/properties/${ID}/x`, { rsc: '1' }));
    expect(gate).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
  });
});

describe('proxy: sitemaps, app-link files, revalidation and invite links (T320)', () => {
  const matches = (path: string) => config.matcher.some((pattern) => new RegExp(`^${pattern}$`).test(path));

  it('leaves the sitemaps, the two app-link files and POST /api/revalidate to their routes (no locale redirect, no GET-only rule)', () => {
    for (const path of ['/sitemap.xml', '/sitemaps/property-en.xml', '/sitemaps/static-ar.xml', '/sitemaps/broker-ar-2.xml',
      '/.well-known/apple-app-site-association', '/.well-known/assetlinks.json', '/api/revalidate']) {
      expect(matches(path), path).toBe(false);
    }
  });

  it('still handles every other path, including other .well-known and api paths', () => {
    for (const path of ['/sitemap.xml.bak', '/sitemaps', '/sitemaps/', '/.well-known/security.txt', '/.well-known/assetlinks.json.x',
      '/api/revalidate/x', '/api/other', '/en/sitemap.xml', '/invite/abc']) {
      expect(matches(path), path).toBe(true);
    }
  });

  it('sends /invite/<token> to the preferred locale, keeping the token', async () => {
    const ar = await proxy(request('/invite/Tk_123-abc', { 'accept-language': 'ar-OM,ar;q=0.9' }));
    expect(ar.status).toBe(307);
    expect(ar.headers.get('location')).toBe('https://www.example.test/ar/invite/Tk_123-abc');
    expect(ar.headers.get('cache-control')).toBe('private, no-store');
    const en = await proxy(request('/invite/Tk_123-abc', { 'accept-language': 'ar', cookie: 'NEXT_LOCALE=en' }));
    expect(en.headers.get('location')).toBe('https://www.example.test/en/invite/Tk_123-abc');
  });
});
