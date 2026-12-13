import { sitemapIndexResponse } from '../../src/features/seo/sitemap-routes';
import { sitemapDeps } from '../../src/features/seo/server';

// Built per request from the renderer's feed (kept briefly in memory); the CDN keeps it one HTML TTL.
export const dynamic = 'force-dynamic';

export function GET(): Promise<Response> {
  return sitemapIndexResponse(sitemapDeps());
}
