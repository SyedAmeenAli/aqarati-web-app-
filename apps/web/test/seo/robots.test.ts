import { describe, expect, it } from 'vitest';
import { robotsFor } from '../../src/features/seo/robots';

describe('robots.txt', () => {
  it('in production allows public pages, disallows private paths and names the sitemap index', () => {
    expect(robotsFor({ APP_ENV: 'production', WEB_PUBLIC_ORIGIN: 'https://www.example.test' })).toEqual({
      rules: {
        userAgent: '*',
        allow: '/',
        disallow: ['/*/account', '/*/workspace', '/*/sign-in', '/*/signup', '/*/verify-phone', '/*/forgot', '/*/search', '/api/'],
      },
      sitemap: 'https://www.example.test/sitemap.xml',
    });
  });

  it('in production without WEB_PUBLIC_ORIGIN has no Sitemap line', () => {
    expect(robotsFor({ APP_ENV: 'production' })).not.toHaveProperty('sitemap');
  });

  it('disallows everything outside production (staging, development, unset)', () => {
    for (const APP_ENV of ['staging', 'development', undefined]) {
      expect(robotsFor({ APP_ENV, WEB_PUBLIC_ORIGIN: 'https://www.example.test' })).toEqual({ rules: { userAgent: '*', disallow: '/' } });
    }
  });
});
