import 'server-only';
import { rendererClient, type RendererClient } from '../../api/server';
import type { components } from '../../api/generated/openapi';
import { htmlTtlSeconds } from '../../lib/cache';
import type { Locale } from '../../lib/locale';

export type PropertyListItem = components['schemas']['PropertyListItem'];

export const LATEST_LIMIT = 8;
/** The in-process copy is short: a hidden listing leaves the page within one HTML TTL plus at most this. */
export const MAX_KEEP_SECONDS = 60;

/**
 * The newest listings for the landing page, kept per language for at most MAX_KEEP_SECONDS (or the HTML TTL when
 * shorter), so a burst of CDN misses makes one API call. Null when the renderer is not configured (API_INTERNAL_URL
 * not set): the page then leaves the section out. A failure is passed on (the error page) and never kept.
 * `forget()` empties the copy: on-demand revalidation calls it before the page is rendered again.
 */
export function createLatestListings({
  client,
  ttlSeconds,
  now = Date.now,
}: {
  client: () => RendererClient | null;
  ttlSeconds: () => number;
  now?: () => number;
}): LatestListings {
  const kept = new Map<Locale, { at: number; items: PropertyListItem[] }>();
  let warned = false;
  const latest = async (locale: Locale) => {
    const renderer = client();
    if (!renderer) {
      if (!warned) {
        warned = true;
        console.warn('web config: API_INTERNAL_URL is not set; public pages render without API data');
      }
      return null;
    }
    const entry = kept.get(locale);
    if (entry && now() - entry.at < Math.min(MAX_KEEP_SECONDS, ttlSeconds()) * 1000) return entry.items;
    const page = await renderer.get('/properties', { locale, query: { sort: 'newest', limit: LATEST_LIMIT } });
    kept.set(locale, { at: now(), items: page.items });
    return page.items;
  };
  return Object.assign(latest, { forget: () => kept.clear() });
}

export type LatestListings = ((locale: Locale) => Promise<PropertyListItem[] | null>) & { forget: () => void };

export const latestListings = createLatestListings({ client: rendererClient, ttlSeconds: () => htmlTtlSeconds() });

/** For the revalidation handler: the next landing render reads the API again. */
export const forgetLatestListings = () => latestListings.forget();
