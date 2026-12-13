import { describe, expect, it, vi } from 'vitest';
import type { RendererClient } from '../../src/api/server';
import {
  CRAWL_DEADLINE_SECONDS,
  createSitemapFeed,
  FAILURE_KEEP_SECONDS,
  MAX_FEED_PAGES,
  entryPath,
  FEED_PAGE_SIZE,
  MAX_URLS_PER_FILE,
  parseSitemapFile,
  partsOf,
  sitemapFileName,
  sitemapIndexXml,
  SITEMAP_TYPES,
  slicePart,
  STATIC_PATHS,
  urlsetXml,
} from '../../src/features/seo/sitemap';

const ORIGIN = 'https://www.example.test';
const ID = '0192a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';

describe('sitemap file names', () => {
  it('reads <type>-<locale>.xml, the split parts -2, -3 and static-<locale>.xml', () => {
    expect(parseSitemapFile('property-en.xml')).toEqual({ kind: 'type', type: 'property', locale: 'en', part: 1 });
    expect(parseSitemapFile('provider-ar-3.xml')).toEqual({ kind: 'type', type: 'provider', locale: 'ar', part: 3 });
    expect(parseSitemapFile('static-ar.xml')).toEqual({ kind: 'static', locale: 'ar' });
    for (const type of SITEMAP_TYPES) expect(parseSitemapFile(`${type}-en.xml`)?.kind).toBe('type');
  });

  it('refuses unknown types and locales, part 1 or 0 written out, leading zeros and anything else', () => {
    for (const name of ['user-en.xml', 'property-fr.xml', 'property-en-1.xml', 'property-en-0.xml', 'property-en-02.xml', 'static-en-2.xml',
      'property-en.xml.gz', 'property-en', '../property-en.xml', 'Property-en.xml', 'property-en-99999999.xml', '']) {
      expect(parseSitemapFile(name), name).toBeNull();
    }
  });

  it('names a part as the index lists it', () => {
    expect(sitemapFileName({ kind: 'type', type: 'broker', locale: 'en', part: 1 })).toBe('broker-en.xml');
    expect(sitemapFileName({ kind: 'type', type: 'broker', locale: 'en', part: 2 })).toBe('broker-en-2.xml');
    expect(sitemapFileName({ kind: 'static', locale: 'ar' })).toBe('static-ar.xml');
  });
});

describe('splitting above 50,000 URLs', () => {
  it('has one file up to 50,000 entries, then one more per 50,000', () => {
    expect(MAX_URLS_PER_FILE).toBe(50_000);
    expect(partsOf(0)).toBe(1);
    expect(partsOf(50_000)).toBe(1);
    expect(partsOf(50_001)).toBe(2);
    expect(partsOf(150_001)).toBe(4);
  });

  it('gives each part its own 50,000 entries, and null for a part past the end', () => {
    const entries = Array.from({ length: 100_001 }, (_, i) => i);
    expect(slicePart(entries, 1)).toHaveLength(50_000);
    expect(slicePart(entries, 2)?.[0]).toBe(50_000);
    expect(slicePart(entries, 3)).toEqual([100_000]);
    expect(slicePart(entries, 4)).toBeNull();
    expect(slicePart([], 1)).toEqual([]);
    expect(slicePart([], 2)).toBeNull();
  });
});

describe('page paths of the feed entries', () => {
  const entry = { id: ID, slug: 'sea-view-villa', updated_at: '2026-12-01T08:00:00Z' };

  it('maps each type to its public page', () => {
    expect(entryPath('property', entry)).toBe(`/properties/${ID}/sea-view-villa`);
    expect(entryPath('professional', entry)).toBe(`/professionals/${ID}/sea-view-villa`);
    expect(entryPath('project', entry)).toBe(`/projects/${ID}/sea-view-villa`);
    expect(entryPath('provider', entry)).toBe(`/maintenance/providers/${ID}/sea-view-villa`);
    expect(entryPath('broker', entry)).toBe(`/brokers/${ID}/sea-view-villa`);
  });

  it('drops an entry whose id or slug is not a plain path segment', () => {
    for (const bad of [{ ...entry, id: '../x' }, { ...entry, slug: 'a/b' }, { ...entry, slug: '' }, { ...entry, slug: '<x>' }]) {
      expect(entryPath('property', bad)).toBeNull();
    }
  });
});

describe('urlset XML', () => {
  it('lists absolute URLs in the file language with lastmod and en, ar, x-default alternates', () => {
    const xml = urlsetXml(ORIGIN, 'ar', [{ path: `/properties/${ID}/villa`, lastmod: '2026-12-01T08:00:00Z' }, { path: '' }]);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">')).toBe(true);
    expect(xml).toContain(`<url><loc>${ORIGIN}/ar/properties/${ID}/villa</loc><lastmod>2026-12-01T08:00:00Z</lastmod>`
      + `<xhtml:link rel="alternate" hreflang="en" href="${ORIGIN}/en/properties/${ID}/villa"/>`
      + `<xhtml:link rel="alternate" hreflang="ar" href="${ORIGIN}/ar/properties/${ID}/villa"/>`
      + `<xhtml:link rel="alternate" hreflang="x-default" href="${ORIGIN}/en/properties/${ID}/villa"/></url>`);
    expect(xml).toContain(`<url><loc>${ORIGIN}/ar</loc><xhtml:link rel="alternate" hreflang="en" href="${ORIGIN}/en"/>`);
    expect(xml.trimEnd().endsWith('</urlset>')).toBe(true);
  });

  it('is an empty urlset without entries', () => {
    expect(urlsetXml(ORIGIN, 'en', [])).toMatch(/<urlset [^>]+>\n<\/urlset>\n$/);
  });

  it('escapes XML characters', () => {
    expect(urlsetXml(ORIGIN, 'en', [{ path: '/a&b' }])).toContain('/en/a&amp;b</loc>');
  });
});

describe('sitemap index XML', () => {
  it('lists every file with its absolute URL', () => {
    const xml = sitemapIndexXml(ORIGIN, ['static-en.xml', 'property-en-2.xml']);
    expect(xml).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain(`<sitemap><loc>${ORIGIN}/sitemaps/static-en.xml</loc></sitemap>`);
    expect(xml).toContain(`<sitemap><loc>${ORIGIN}/sitemaps/property-en-2.xml</loc></sitemap>`);
  });
});

describe('static pages', () => {
  it('has the landing, the directories, the Loan Calculator and the legal pages; never a private page', () => {
    expect(STATIC_PATHS).toEqual(['', '/properties', '/development', '/professionals', '/maintenance', '/brokers', '/loan-calculator', '/legal/terms', '/legal/privacy']);
    for (const path of STATIC_PATHS) expect(path).not.toMatch(/account|workspace|sign-in|signup|verify-phone|forgot|search|api/);
  });
});

function fakeClient(pages: Record<string, { items: unknown[]; next_cursor: string | null }>, categories: unknown[] = []) {
  const lookup = vi.fn(async (path: string, init: { query?: { type?: string; cursor?: string } }) => {
    if (path === '/maintenance/categories') return { found: true, body: categories };
    const key = `${init.query?.type}:${init.query?.cursor ?? ''}`;
    const page = pages[key];
    return page ? { found: true, body: page } : { found: false, details: [] };
  });
  return { client: { lookup, get: vi.fn() } as unknown as RendererClient, lookup };
}

const row = (n: number) => ({ id: `0192a1b2-c3d4-7e5f-8a6b-${String(n).padStart(12, '0')}`, slug: `item-${n}`, updated_at: '2026-12-01T08:00:00Z' });

describe('sitemap feed from the renderer', () => {
  it('pages through GET /public/sitemap 100 at a time until next_cursor is null', async () => {
    const { client, lookup } = fakeClient({
      'property:': { items: [row(1), row(2)], next_cursor: 'c1' },
      'property:c1': { items: [row(3)], next_cursor: null },
    });
    const feed = createSitemapFeed({ client: () => client, keepSeconds: () => 60 });
    expect(FEED_PAGE_SIZE).toBe(100);
    await expect(feed.entries('property')).resolves.toEqual([row(1), row(2), row(3)]);
    expect(lookup).toHaveBeenCalledWith('/public/sitemap', { locale: 'en', query: { type: 'property', limit: 100 } });
    expect(lookup).toHaveBeenCalledWith('/public/sitemap', { locale: 'en', query: { type: 'property', limit: 100, cursor: 'c1' } });
  });

  it('keeps a type for keepSeconds, shares one crawl between parallel callers, and forget() reads the API again', async () => {
    let now = 0;
    const { client, lookup } = fakeClient({ 'broker:': { items: [row(1)], next_cursor: null }, 'property:': { items: [], next_cursor: null } });
    const feed = createSitemapFeed({ client: () => client, keepSeconds: () => 60, now: () => now });
    await Promise.all([feed.entries('broker'), feed.entries('broker')]);
    expect(lookup).toHaveBeenCalledTimes(1);
    now = 59_999;
    await feed.entries('broker');
    expect(lookup).toHaveBeenCalledTimes(1);
    feed.forget(['property']);
    await feed.entries('broker');
    expect(lookup).toHaveBeenCalledTimes(1);
    feed.forget(['broker']);
    await feed.entries('broker');
    expect(lookup).toHaveBeenCalledTimes(2);
    now = 200_000;
    await feed.entries('broker');
    expect(lookup).toHaveBeenCalledTimes(3);
    feed.forget();
    await feed.entries('broker');
    expect(lookup).toHaveBeenCalledTimes(4);
  });

  it('fails (and keeps no entries) on an API error, a repeated cursor or a malformed page', async () => {
    const failing = fakeClient({});
    const feed = createSitemapFeed({ client: () => failing.client, keepSeconds: () => 60 });
    await expect(feed.entries('project')).rejects.toThrow();
    // The failure itself is remembered for FAILURE_KEEP_SECONDS (tested below).
    await expect(feed.entries('project')).rejects.toThrow();
    expect(failing.lookup).toHaveBeenCalledTimes(1);

    const loop = fakeClient({ 'project:': { items: [row(1)], next_cursor: 'c' }, 'project:c': { items: [row(2)], next_cursor: 'c' } });
    await expect(createSitemapFeed({ client: () => loop.client, keepSeconds: () => 60 }).entries('project')).rejects.toThrow();

    const malformed = fakeClient({ 'project:': { items: 'x' as unknown as unknown[], next_cursor: null } });
    await expect(createSitemapFeed({ client: () => malformed.client, keepSeconds: () => 60 }).entries('project')).rejects.toThrow();
  });

  it('is null without the renderer setting', async () => {
    const feed = createSitemapFeed({ client: () => null, keepSeconds: () => 60 });
    await expect(feed.entries('property')).resolves.toBeNull();
    await expect(feed.categories()).resolves.toBeNull();
  });

  it('reads the maintenance category keys (plain segments only)', async () => {
    const { client } = fakeClient({}, [{ key: 'plumbing', name_en: 'Plumbing', name_ar: 'سباكة' }, { key: '../x', name_en: 'x', name_ar: 'x' }]);
    const feed = createSitemapFeed({ client: () => client, keepSeconds: () => 60 });
    await expect(feed.categories()).resolves.toEqual(['plumbing']);
  });
});

describe('sitemap feed limits', () => {
  it('remembers a failure for FAILURE_KEEP_SECONDS: misses then fail at once without calling the API; forget() clears it', async () => {
    let now = 0;
    const failing = fakeClient({});
    const feed = createSitemapFeed({ client: () => failing.client, keepSeconds: () => 60, now: () => now });
    expect(FAILURE_KEEP_SECONDS).toBe(30);
    await expect(feed.entries('property')).rejects.toThrow();
    now = 29_999;
    await expect(feed.entries('property')).rejects.toThrow();
    expect(failing.lookup).toHaveBeenCalledTimes(1);
    now = 30_000;
    await expect(feed.entries('property')).rejects.toThrow();
    expect(failing.lookup).toHaveBeenCalledTimes(2);
    feed.forget(['property']);
    await expect(feed.entries('property')).rejects.toThrow();
    expect(failing.lookup).toHaveBeenCalledTimes(3);
  });

  it('gives up a crawl that runs longer than CRAWL_DEADLINE_SECONDS or more than MAX_FEED_PAGES pages', async () => {
    let now = 0;
    const lookup = vi.fn(async (_path: string, init: { query?: { cursor?: string } }) => {
      now += 20_000;
      return { found: true, body: { items: [row(Number(init.query?.cursor ?? 0))], next_cursor: String(Number(init.query?.cursor ?? 0) + 1) } };
    });
    const slow = createSitemapFeed({ client: () => ({ lookup, get: vi.fn() }) as unknown as RendererClient, keepSeconds: () => 60, now: () => now });
    expect(CRAWL_DEADLINE_SECONDS).toBe(60);
    await expect(slow.entries('property')).rejects.toThrow(/deadline/);
    expect(lookup.mock.calls.length).toBeLessThanOrEqual(4);

    // What the 60 s deadline can reach within the renderer's 600 calls a minute: 60,000 entries per type.
    expect(MAX_FEED_PAGES).toBe(600);
    const endless = vi.fn(async (_path: string, init: { query?: { cursor?: string } }) => ({
      found: true,
      body: { items: [], next_cursor: String(Number(init.query?.cursor ?? 0) + 1) },
    }));
    const big = createSitemapFeed({ client: () => ({ lookup: endless, get: vi.fn() }) as unknown as RendererClient, keepSeconds: () => 60, now: () => 0 });
    await expect(big.entries('property')).rejects.toThrow(/did not end/);
    expect(endless).toHaveBeenCalledTimes(600);
  });
});
