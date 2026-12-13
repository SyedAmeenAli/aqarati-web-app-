import type { MetadataRoute } from 'next';
import { siteOrigin } from '../../lib/seo';

type Env = Record<string, string | undefined>;

/** Never crawled in production: session pages, sign-up and sign-in, search results (any query) and route handlers. */
const PRIVATE = ['/*/account', '/*/workspace', '/*/sign-in', '/*/signup', '/*/verify-phone', '/*/forgot', '/*/search', '/api/'];

/** robots.txt: only production is crawled (staging and development disallow everything, sitemaps still build). */
export function robotsFor(env: Env = process.env): MetadataRoute.Robots {
  if (env.APP_ENV !== 'production') return { rules: { userAgent: '*', disallow: '/' } };
  const origin = siteOrigin(env);
  return {
    rules: { userAgent: '*', allow: '/', disallow: PRIVATE },
    ...(origin ? { sitemap: `${origin.origin}/sitemap.xml` } : {}),
  };
}
