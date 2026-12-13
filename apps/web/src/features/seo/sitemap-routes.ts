import 'server-only';
import { ABOUT_PAGES } from '../about/about-redirects';
import { cacheControl } from '../../lib/cache';
import { LOCALES } from '../../lib/locale';
import {
  categoryPath,
  entryPath,
  parseSitemapFile,
  partsOf,
  RememberedFailure,
  sitemapFileName,
  sitemapIndexXml,
  SITEMAP_TYPES,
  slicePart,
  STATIC_PATHS,
  urlsetXml,
  type SitemapFeed,
  type SitemapUrl,
} from './sitemap';

// The answers of /sitemap.xml and /sitemaps/<file>: XML cached by the CDN like public pages (one HTML TTL), 404 for
// an unknown file or without WEB_PUBLIC_ORIGIN or the renderer, 503 (never cached) when the API fails. Bodies of
// failures are empty.

export interface SitemapDeps {
  /** WEB_PUBLIC_ORIGIN, or null. */
  origin: URL | null;
  feed: SitemapFeed;
  ttlSeconds: number;
  /** True in production only; otherwise (and when left out) the files say noindex, like the pages (proxy.ts). */
  indexable?: boolean;
}

const NO_STORE = 'private, no-store';

function xml(body: string, { ttlSeconds, indexable }: SitemapDeps): Response {
  const headers = new Headers({ 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': cacheControl('public', ttlSeconds) });
  if (!indexable) headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(body, { status: 200, headers });
}

const empty = (status: 404 | 503) => new Response(null, { status, headers: { 'Cache-Control': NO_STORE } });

function failed(error: unknown): Response {
  // A remembered failure was logged when it happened. The renderer client already logged its own failures with a
  // request id; this names the route only.
  if (error instanceof RememberedFailure) return empty(503);
  console.error(JSON.stringify({ severity: 'ERROR', message: 'sitemap unavailable', reason: error instanceof Error ? error.message : 'unknown' }));
  return empty(503);
}

export async function sitemapIndexResponse(deps: SitemapDeps): Promise<Response> {
  const { origin, feed } = deps;
  if (!origin) return empty(404);
  try {
    const counts = await Promise.all(SITEMAP_TYPES.map(async (type) => (await feed.entries(type))?.length ?? null));
    if (counts.some((count) => count === null)) return empty(404);
    const files = LOCALES.flatMap((locale) => [
      sitemapFileName({ kind: 'static', locale }),
      ...SITEMAP_TYPES.flatMap((type, index) =>
        Array.from({ length: partsOf(counts[index]!) }, (_, part) => sitemapFileName({ kind: 'type', type, locale, part: part + 1 })),
      ),
    ]);
    return xml(sitemapIndexXml(origin.origin, files), deps);
  } catch (error) {
    return failed(error);
  }
}

export async function sitemapFileResponse(name: string, deps: SitemapDeps): Promise<Response> {
  const { origin, feed } = deps;
  const file = parseSitemapFile(name);
  if (!file || !origin) return empty(404);
  try {
    let urls: SitemapUrl[];
    if (file.kind === 'static') {
      const categories = await feed.categories();
      if (categories === null) return empty(404);
      urls = [
        ...STATIC_PATHS.map((path) => ({ path })),
        ...ABOUT_PAGES.map((page) => ({ path: `/about-us${page}` })),
        ...categories.map((key) => ({ path: categoryPath(key) })),
      ];
    } else {
      const entries = await feed.entries(file.type);
      const part = entries === null ? null : slicePart(entries, file.part);
      if (part === null) return empty(404);
      urls = part.flatMap((entry) => {
        const path = entryPath(file.type, entry);
        return path === null ? [] : [{ path, lastmod: entry.updated_at }];
      });
    }
    return xml(urlsetXml(origin.origin, file.locale, urls), deps);
  } catch (error) {
    return failed(error);
  }
}
