import { describe, expect, it, vi } from 'vitest';
import { PRIVATE_ROBOTS, publicMetadata, siteOrigin } from '../../src/lib/seo';

describe('publicMetadata', () => {
  it('gives the canonical URL and hreflang alternates en, ar and x-default (English)', () => {
    const meta = publicMetadata({ locale: 'ar', path: '', title: 'T', description: 'D', env: { APP_ENV: 'production' } });
    expect(meta.alternates).toEqual({
      canonical: '/ar',
      languages: { en: '/en', ar: '/ar', 'x-default': '/en' },
    });
  });

  it('keeps the path after the locale for every language', () => {
    const meta = publicMetadata({ locale: 'en', path: '/loan-calculator', title: 'T', description: 'D', env: { APP_ENV: 'production' } });
    expect(meta.alternates?.canonical).toBe('/en/loan-calculator');
    expect(meta.alternates?.languages).toEqual({
      en: '/en/loan-calculator',
      ar: '/ar/loan-calculator',
      'x-default': '/en/loan-calculator',
    });
  });

  it('sets Open Graph defaults in the page language', () => {
    const meta = publicMetadata({ locale: 'ar', path: '', title: 'عقاراتي', description: 'وصف', env: { APP_ENV: 'production' } });
    expect(meta.openGraph).toEqual({
      type: 'website',
      siteName: 'عقاراتي',
      title: 'عقاراتي',
      description: 'وصف',
      url: '/ar',
      locale: 'ar_OM',
      alternateLocale: ['en_OM'],
    });
    expect(meta.title).toBe('عقاراتي');
  });

  it('uses WEB_PUBLIC_ORIGIN as the base of absolute URLs when it is a valid https origin', () => {
    const meta = publicMetadata({
      locale: 'en',
      path: '',
      title: 'T',
      description: 'D',
      env: { APP_ENV: 'production', WEB_PUBLIC_ORIGIN: 'https://www.example.test' },
    });
    expect(String(meta.metadataBase)).toBe('https://www.example.test/');
  });

  it('is noindex outside production and indexable in production', () => {
    expect(publicMetadata({ locale: 'en', path: '', title: 'T', description: 'D', env: { APP_ENV: 'staging' } }).robots).toEqual(PRIVATE_ROBOTS);
    expect(publicMetadata({ locale: 'en', path: '', title: 'T', description: 'D', env: {} }).robots).toEqual(PRIVATE_ROBOTS);
    expect(publicMetadata({ locale: 'en', path: '', title: 'T', description: 'D', env: { APP_ENV: 'production' } }).robots).toBeUndefined();
  });

  it('never puts the query string in the canonical URL', () => {
    expect(() => publicMetadata({ locale: 'en', path: '/properties?x=1', title: 'T', description: 'D', env: {} })).toThrow();
  });
});

describe('siteOrigin', () => {
  it('accepts only a plain https origin', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(siteOrigin({ WEB_PUBLIC_ORIGIN: 'https://www.example.test' })?.href).toBe('https://www.example.test/');
    expect(siteOrigin({})).toBeNull();
    expect(siteOrigin({ WEB_PUBLIC_ORIGIN: 'http://www.example.test' })).toBeNull();
    expect(siteOrigin({ WEB_PUBLIC_ORIGIN: 'https://www.example.test/x' })).toBeNull();
  });
});

describe('PRIVATE_ROBOTS', () => {
  it('is noindex, nofollow (auth, account and workspace groups everywhere)', () => {
    expect(PRIVATE_ROBOTS).toEqual({ index: false, follow: false });
  });
});

describe('publicMetadata: share image', () => {
  it('adds the cover as the Open Graph image and a large Twitter card when an image is given', () => {
    const meta = publicMetadata({
      locale: 'en',
      path: '/properties/x/y',
      title: 'Villa',
      description: 'D',
      image: 'https://media.example.test/p/w640.webp',
      env: { APP_ENV: 'production' },
    });
    expect(meta.openGraph).toMatchObject({ images: [{ url: 'https://media.example.test/p/w640.webp' }] });
    expect(meta.twitter).toEqual({ card: 'summary_large_image', title: 'Villa', description: 'D', images: ['https://media.example.test/p/w640.webp'] });
  });

  it('has a small Twitter card without an image', () => {
    const meta = publicMetadata({ locale: 'en', path: '/properties/x/y', title: 'Villa', description: 'D', env: { APP_ENV: 'production' } });
    expect(meta.twitter).toEqual({ card: 'summary', title: 'Villa', description: 'D' });
  });
});

describe('siteOrigin: warning', () => {
  it('reports a malformed WEB_PUBLIC_ORIGIN once per process, without its value', async () => {
    // A fresh copy of the module: earlier tests already used up this process's warning.
    vi.resetModules();
    const fresh = await import('../../src/lib/seo');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (let i = 0; i < 3; i++) expect(fresh.siteOrigin({ WEB_PUBLIC_ORIGIN: 'http://bad.example.test' })).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.flat().join(' ')).not.toContain('bad.example.test');
    warn.mockRestore();
  });
});
