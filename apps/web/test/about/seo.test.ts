import { describe, expect, it, vi } from 'vitest';
import { ABOUT_PAGES } from '../../src/features/about/about-redirects';
import { aboutMetadata } from '../../src/features/about/metadata';
import type { SitemapFeed } from '../../src/features/seo/sitemap';
import { sitemapFileResponse } from '../../src/features/seo/sitemap-routes';
import { cacheControl, pageGroup } from '../../src/lib/cache';

const ORIGIN = new URL('https://www.example.test');
const feed = { entries: vi.fn(async () => []), categories: vi.fn(async () => []), forget: vi.fn() } as unknown as SitemapFeed;

describe('About pages in the static sitemaps', () => {
  for (const locale of ['en', 'ar'] as const) {
    it(`static-${locale}.xml lists every About page once, with hreflang alternates`, async () => {
      const xml = await (await sitemapFileResponse(`static-${locale}.xml`, { origin: ORIGIN, feed, ttlSeconds: 300 })).text();
      const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
      for (const page of ABOUT_PAGES) {
        const url = `${ORIGIN.origin}/${locale}/about-us${page}`;
        expect(locs.filter((loc) => loc === url), url).toHaveLength(1);
        expect(xml).toContain(`hreflang="ar" href="${ORIGIN.origin}/ar/about-us${page}"/>`);
        expect(xml).toContain(`hreflang="x-default" href="${ORIGIN.origin}/en/about-us${page}"/>`);
      }
      expect(locs.filter((loc) => loc.includes('/about-us'))).toHaveLength(15);
      for (const kind of ['privacy', 'terms']) expect(locs.filter((loc) => loc.endsWith(`/${kind}`))).toEqual([`${ORIGIN.origin}/${locale}/legal/${kind}`]);
    });
  }
});

describe('About pages cache group', () => {
  it('are static pages, kept by the CDN for a day like the legal pages (their words change only with a release)', () => {
    for (const page of ABOUT_PAGES) {
      for (const locale of ['en', 'ar']) expect(pageGroup(`/${locale}/about-us${page}`), page).toBe('static');
    }
    expect(cacheControl(pageGroup('/en/about-us/faq'), 300)).toBe('public, s-maxage=86400');
  });
});

describe('About pages metadata', () => {
  it('canonical, hreflang and Open Graph per page; indexable in production only', () => {
    const production = aboutMetadata('ar', '/faq', { APP_ENV: 'production' });
    expect(production.alternates?.canonical).toBe('/ar/about-us/faq');
    expect(production.alternates?.languages).toEqual({ en: '/en/about-us/faq', ar: '/ar/about-us/faq', 'x-default': '/en/about-us/faq' });
    expect(production.title).toBe('الأسئلة الشائعة — AQARATI');
    expect(production.description).toBe('إجابات عن الأسئلة الشائعة حول عقاراتي والتوثيق ووسيط عقاراتي والرسوم والخصوصية.');
    expect(production.openGraph).toMatchObject({ url: '/ar/about-us/faq', locale: 'ar_OM', title: 'الأسئلة الشائعة — AQARATI' });
    expect(production.robots).toBeUndefined();
    expect(aboutMetadata('en', '/faq', { APP_ENV: 'staging' }).robots).toEqual({ index: false, follow: false });
  });

  it('the About home keeps the old site title, without the suffix', () => {
    const meta = aboutMetadata('en', '', { APP_ENV: 'production' });
    expect(meta.title).toBe("AQARATI — Oman's Property Ecosystem");
    expect(meta.alternates?.canonical).toBe('/en/about-us');
  });
});
