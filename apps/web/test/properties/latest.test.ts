import { afterEach, describe, expect, it, vi } from 'vitest';
import { RendererError, type RendererClient } from '../../src/api/server';
import { createLatestListings, LATEST_LIMIT, MAX_KEEP_SECONDS } from '../../src/features/properties/latest';

const item = (id: string) => ({ id, title: `Listing ${id}` });

function fakeClient(answer: () => Promise<unknown>) {
  const get = vi.fn<(...args: unknown[]) => Promise<unknown>>(() => answer());
  return { client: { get } as unknown as RendererClient, get };
}

afterEach(() => vi.restoreAllMocks());

describe('latest listings for the landing page', () => {
  it('asks the renderer for the eight newest listings in the page language', async () => {
    const { client, get } = fakeClient(async () => ({ items: [item('a')], next_cursor: null, truncated: false }));
    const latest = createLatestListings({ client: () => client, ttlSeconds: () => 300 });
    await expect(latest('ar')).resolves.toEqual([item('a')]);
    expect(LATEST_LIMIT).toBe(8);
    expect(get).toHaveBeenCalledWith('/properties', { locale: 'ar', query: { sort: 'newest', limit: 8 } });
  });

  it('keeps the answer per language for at most 60 seconds (less when the HTML TTL is shorter), then asks again', async () => {
    let now = 0;
    const { client, get } = fakeClient(async () => ({ items: [], next_cursor: null, truncated: false }));
    const latest = createLatestListings({ client: () => client, ttlSeconds: () => 300, now: () => now });
    expect(MAX_KEEP_SECONDS).toBe(60);
    await latest('en');
    now = 59_999;
    await latest('en');
    expect(get).toHaveBeenCalledTimes(1);
    await latest('ar');
    expect(get).toHaveBeenCalledTimes(2);
    now = 60_000;
    await latest('en');
    expect(get).toHaveBeenCalledTimes(3);

    const short = createLatestListings({ client: () => client, ttlSeconds: () => 10, now: () => now });
    await short('en');
    now += 10_000;
    await short('en');
    expect(get).toHaveBeenCalledTimes(5);
  });

  it('forgets its copy on demand (revalidation): the next render asks the API again', async () => {
    const { client, get } = fakeClient(async () => ({ items: [], next_cursor: null, truncated: false }));
    const latest = createLatestListings({ client: () => client, ttlSeconds: () => 300, now: () => 0 });
    await latest('en');
    latest.forget();
    await latest('en');
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('is null without a renderer (API_INTERNAL_URL not set) and warns once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const latest = createLatestListings({ client: () => null, ttlSeconds: () => 300 });
    await expect(latest('en')).resolves.toBeNull();
    await expect(latest('ar')).resolves.toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain('API_INTERNAL_URL');
  });

  it('passes a failure on (the error page) and does not keep it', async () => {
    let fail = true;
    const { client, get } = fakeClient(async () => {
      if (fail) throw new RendererError({ status: 503, requestId: 'req-1', path: '/properties' });
      return { items: [item('b')], next_cursor: null, truncated: false };
    });
    const latest = createLatestListings({ client: () => client, ttlSeconds: () => 300 });
    await expect(latest('en')).rejects.toBeInstanceOf(RendererError);
    fail = false;
    await expect(latest('en')).resolves.toEqual([item('b')]);
    expect(get).toHaveBeenCalledTimes(2);
  });
});
