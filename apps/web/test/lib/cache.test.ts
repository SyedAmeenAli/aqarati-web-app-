import { readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { cacheControl, htmlTtlSeconds, pageGroup } from '../../src/lib/cache';

describe('pageGroup', () => {
  it('puts the landing and browse pages in the public group', () => {
    for (const path of ['/en', '/ar', '/en/properties', '/ar/properties/0192f3a1/villa', '/en/development', '/en/maintenance', '/en/brokers', '/en/professionals/x', '/en/projects/x', '/en/search']) {
      expect(pageGroup(path), path).toBe('public');
    }
  });

  it('puts the Loan Calculator, legal and About pages in the long-lived group', () => {
    for (const path of ['/en/loan-calculator', '/ar/legal/terms', '/en/legal/privacy', '/ar/about-us', '/en/about-us/faq']) expect(pageGroup(path), path).toBe('static');
  });

  it('puts auth, account and workspace pages, and anything unknown, in the private group', () => {
    const paths = ['/en/sign-in', '/ar/signup', '/en/signup/agent', '/en/verify-phone', '/en/forgot', '/en/invite/abc', '/en/account-suspended', '/en/account', '/en/home', '/en/verification', '/en/workspace', '/en/activity', '/en/unknown', '/xx', '/'];
    for (const path of paths) expect(pageGroup(path), path).toBe('private');
  });
});

describe('pageGroup: every session route', () => {
  it('is private for every page of the auth, account and workspace groups (none may sit under a public section)', () => {
    const app = new URL('../../app/[locale]/', import.meta.url);
    const sections = ['(auth)', '(account)', '(workspace)'].flatMap((group) =>
      readdirSync(new URL(`${encodeURIComponent(group)}/`, app), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name),
    );
    expect(sections.length).toBeGreaterThan(5);
    for (const section of sections) {
      for (const locale of ['en', 'ar']) expect(pageGroup(`/${locale}/${section}/x`), section).toBe('private');
    }
  });
});

describe('cacheControl', () => {
  it('lets the CDN keep public pages for one TTL and serve them stale for one more', () => {
    expect(cacheControl('public', 300)).toBe('public, s-maxage=300, stale-while-revalidate=300');
  });

  it('keeps the Loan Calculator, legal and About pages for a day', () => {
    expect(cacheControl('static', 300)).toBe('public, s-maxage=86400');
  });

  it('never stores auth, account and workspace pages', () => {
    expect(cacheControl('private', 300)).toBe('private, no-store');
  });
});

describe('htmlTtlSeconds', () => {
  it('is 300 by default and reads HTML_TTL_SECONDS', () => {
    expect(htmlTtlSeconds({})).toBe(300);
    expect(htmlTtlSeconds({ HTML_TTL_SECONDS: '120' })).toBe(120);
    // An empty line, as in example.env, is the same as unset.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(htmlTtlSeconds({ HTML_TTL_SECONDS: '' })).toBe(300);
    expect(warn).not.toHaveBeenCalled();
  });

  it('falls back to 300 for a value that is not a whole number of seconds between 1 and 86400, warning once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const value of ['0', '-5', '1.5', 'abc', '86401', '']) expect(htmlTtlSeconds({ HTML_TTL_SECONDS: value }), value).toBe(300);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
