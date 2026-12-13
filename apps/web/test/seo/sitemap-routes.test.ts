import { describe, expect, it, vi } from 'vitest';
import type { SitemapFeed } from '../../src/features/seo/sitemap';
import { sitemapFileResponse, sitemapIndexResponse } from '../../src/features/seo/sitemap-routes';

const ORIGIN = new URL('https://www.example.test');
const row = (n: number) => ({ id: `0192a1b2-c3d4-7e5f-8a6b-${String(n).padStart(12, '0')}`, slug: `item-${n}`, updated_at: '2026-12-01T08:00:00Z' });

function feed(counts: Partial<Record<string, number>> = {}, fail = false): SitemapFeed {
  return {
    entries: vi.fn(async (type: string) => {
      if (fail) throw new Error('down');
      return Array.from({ length: counts[type] ?? 0 }, (_, i) => row(i + 1));
    }),
    categories: vi.fn(async () => (fail ? Promise.reject(new Error('down')) : ['plumbing'])),
    forget: vi.fn(),
  } as unknown as SitemapFeed;
}

describe('sitemap index /sitemap.xml', () => {
  it('lists static and every type file per locale, plus -2, -3 parts of a type above 50,000 URLs', async () => {
    const response = await sitemapIndexResponse({ origin: ORIGIN, feed: feed({ property: 120_000 }), ttlSeconds: 300 });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/xml; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('public, s-maxage=300, stale-while-revalidate=300');
    const xml = await response.text();
    const files = [...xml.matchAll(/<loc>https:\/\/www\.example\.test\/sitemaps\/([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(files).toEqual([
      'static-en.xml', 'property-en.xml', 'property-en-2.xml', 'property-en-3.xml', 'professional-en.xml', 'project-en.xml', 'provider-en.xml', 'broker-en.xml',
      'static-ar.xml', 'property-ar.xml', 'property-ar-2.xml', 'property-ar-3.xml', 'professional-ar.xml', 'project-ar.xml', 'provider-ar.xml', 'broker-ar.xml',
    ]);
  });

  it('is 404 without WEB_PUBLIC_ORIGIN or the renderer, 503 (never cached) when the API fails', async () => {
    const missing = await sitemapIndexResponse({ origin: null, feed: feed(), ttlSeconds: 300 });
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe('private, no-store');
    const noRenderer = { entries: async () => null, categories: async () => null, forget: () => {} } as unknown as SitemapFeed;
    expect((await sitemapIndexResponse({ origin: ORIGIN, feed: noRenderer, ttlSeconds: 300 })).status).toBe(404);
    const down = await sitemapIndexResponse({ origin: ORIGIN, feed: feed({}, true), ttlSeconds: 300 });
    expect(down.status).toBe(503);
    expect(down.headers.get('cache-control')).toBe('private, no-store');
  });
});

describe('sitemap files /sitemaps/<file>', () => {
  it('lists exactly the public entries the API sent, in the file language', async () => {
    const response = await sitemapFileResponse('broker-ar.xml', { origin: ORIGIN, feed: feed({ broker: 2 }), ttlSeconds: 120 });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/xml; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('public, s-maxage=120, stale-while-revalidate=120');
    const xml = await response.text();
    expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual([
      `https://www.example.test/ar/brokers/${row(1).id}/item-1`,
      `https://www.example.test/ar/brokers/${row(2).id}/item-2`,
    ]);
  });

  it('serves the second part of a split type and 404 for a part past the end', async () => {
    const big = feed({ provider: 50_001 });
    const second = await sitemapFileResponse('provider-en-2.xml', { origin: ORIGIN, feed: big, ttlSeconds: 300 });
    expect(second.status).toBe(200);
    expect((await second.text()).match(/<url>/g)).toHaveLength(1);
    expect((await sitemapFileResponse('provider-en-3.xml', { origin: ORIGIN, feed: big, ttlSeconds: 300 })).status).toBe(404);
  });

  it('builds the static file from the static pages and the maintenance categories', async () => {
    const xml = await (await sitemapFileResponse('static-en.xml', { origin: ORIGIN, feed: feed(), ttlSeconds: 300 })).text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs[0]).toBe('https://www.example.test/en');
    expect(locs).toContain('https://www.example.test/en/about-us');
    expect(locs).toContain('https://www.example.test/en/about-us/faq');
    expect(locs).not.toContain('https://www.example.test/en/about');
    expect(locs).toContain('https://www.example.test/en/maintenance/plumbing');
  });

  it('is 404 for an unknown name and without WEB_PUBLIC_ORIGIN, 503 when the API fails', async () => {
    expect((await sitemapFileResponse('user-en.xml', { origin: ORIGIN, feed: feed(), ttlSeconds: 300 })).status).toBe(404);
    expect((await sitemapFileResponse('property-en.xml', { origin: null, feed: feed(), ttlSeconds: 300 })).status).toBe(404);
    const down = await sitemapFileResponse('property-en.xml', { origin: ORIGIN, feed: feed({}, true), ttlSeconds: 300 });
    expect(down.status).toBe(503);
    expect(down.headers.get('cache-control')).toBe('private, no-store');
    expect(await down.text()).toBe('');
  });
});

describe('sitemaps outside production', () => {
  it('carry X-Robots-Tag noindex outside production only, like the pages', async () => {
    const staging = await sitemapFileResponse('broker-en.xml', { origin: ORIGIN, feed: feed({ broker: 1 }), ttlSeconds: 300, indexable: false });
    expect(staging.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    const index = await sitemapIndexResponse({ origin: ORIGIN, feed: feed(), ttlSeconds: 300, indexable: false });
    expect(index.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    const production = await sitemapFileResponse('broker-en.xml', { origin: ORIGIN, feed: feed({ broker: 1 }), ttlSeconds: 300, indexable: true });
    expect(production.headers.get('x-robots-tag')).toBeNull();
  });
});

describe('sitemap failure logs', () => {
  it('log a real crawl failure once, not each 503 answered from a remembered failure', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { createSitemapFeed } = await import('../../src/features/seo/sitemap');
    const lookup = vi.fn(async () => ({ found: false, details: [] }));
    const live = createSitemapFeed({ client: () => ({ lookup, get: vi.fn() }) as never, keepSeconds: () => 60, now: () => 0 });
    for (let i = 0; i < 3; i++) expect((await sitemapFileResponse('property-en.xml', { origin: ORIGIN, feed: live, ttlSeconds: 300 })).status).toBe(503);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });
});
