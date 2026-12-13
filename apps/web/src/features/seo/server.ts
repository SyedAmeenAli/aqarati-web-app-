import 'server-only';
import { rendererClient } from '../../api/server';
import { htmlTtlSeconds } from '../../lib/cache';
import { siteOrigin } from '../../lib/seo';
import { MAX_KEEP_SECONDS } from '../properties/latest';
import { createSitemapFeed } from './sitemap';
import type { SitemapDeps } from './sitemap-routes';

/**
 * The sitemap feed of this server. Kept at most MAX_KEEP_SECONDS like the newest listings: a revalidation reaches
 * one instance, so another instance's copy is at most this old when the CDN next asks it.
 */
export const sitemapFeed = createSitemapFeed({ client: rendererClient, keepSeconds: () => Math.min(MAX_KEEP_SECONDS, htmlTtlSeconds()) });

export const sitemapDeps = (): SitemapDeps => ({
  origin: siteOrigin(),
  feed: sitemapFeed,
  ttlSeconds: htmlTtlSeconds(),
  indexable: process.env.APP_ENV === 'production',
});
