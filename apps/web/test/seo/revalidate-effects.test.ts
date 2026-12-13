import { describe, expect, it, vi } from 'vitest';
import type { RendererClient } from '../../src/api/server';
import { createLatestListings } from '../../src/features/properties/latest';
import { applyRevalidation } from '../../src/features/seo/revalidate';
import { createSitemapFeed } from '../../src/features/seo/sitemap';

function setup() {
  const latestGet = vi.fn(async () => ({ items: [], next_cursor: null, truncated: false }));
  const feedLookup = vi.fn(async () => ({ found: true, body: { items: [], next_cursor: null } }));
  const client = { get: latestGet, lookup: feedLookup } as unknown as RendererClient;
  const latest = createLatestListings({ client: () => client, ttlSeconds: () => 300 });
  const feed = createSitemapFeed({ client: () => client, keepSeconds: () => 60 });
  const revalidatePath = vi.fn();
  const apply = (paths: string[]) => applyRevalidation(paths, { revalidatePath, forgetLatest: latest.forget, feed });
  return { latest, feed, latestGet, feedLookup, revalidatePath, apply };
}

describe('what a revalidation clears', () => {
  it('calls revalidatePath for each path', () => {
    const { apply, revalidatePath } = setup();
    apply(['/en/properties/x/y', '/sitemap.xml']);
    expect(revalidatePath.mock.calls).toEqual([['/en/properties/x/y'], ['/sitemap.xml']]);
  });

  it('a revalidated page is rendered from the API again: the in-memory newest listings are dropped', async () => {
    const { apply, latest, latestGet } = setup();
    await latest('en');
    await latest('en');
    expect(latestGet).toHaveBeenCalledTimes(1);
    apply(['/en/properties/x/y']);
    await latest('en');
    expect(latestGet).toHaveBeenCalledTimes(2);
  });

  it('a sitemap file drops its own type only; the index drops every type', async () => {
    const { apply, feed, feedLookup } = setup();
    await feed.entries('property');
    await feed.entries('broker');
    expect(feedLookup).toHaveBeenCalledTimes(2);
    apply(['/sitemaps/property-ar-2.xml']);
    await feed.entries('property');
    await feed.entries('broker');
    expect(feedLookup).toHaveBeenCalledTimes(3);
    apply(['/sitemap.xml']);
    await feed.entries('property');
    await feed.entries('broker');
    expect(feedLookup).toHaveBeenCalledTimes(5);
  });

  it('the static file keeps the categories fresh too', async () => {
    const { apply, feed, feedLookup } = setup();
    feedLookup.mockResolvedValue({ found: true, body: [] } as never);
    await feed.categories();
    await feed.categories();
    expect(feedLookup).toHaveBeenCalledTimes(1);
    apply(['/sitemaps/static-en.xml']);
    await feed.categories();
    expect(feedLookup).toHaveBeenCalledTimes(2);
  });
});
