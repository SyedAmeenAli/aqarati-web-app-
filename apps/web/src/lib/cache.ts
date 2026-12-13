// Cache-Control of every page, set by proxy.ts and honoured by the CDN (architecture 129.2). Public HTML holds no
// user data and sets no cookie, so the CDN may keep it for one TTL; session pages are never stored. A page that
// is not listed here is private: a new public page is cached only once it is added on purpose.
export type PageGroup = 'public' | 'static' | 'private';

/** First path segment after the locale ('' for the landing page) of the server-rendered public pages. */
const PUBLIC = new Set(['', 'properties', 'development', 'maintenance', 'brokers', 'professionals', 'projects', 'search']);
/** Pages that change only with a release: the Loan Calculator, the legal pages and the About pages (T331). */
const STATIC = new Set(['loan-calculator', 'legal', 'about-us']);

export const DEFAULT_HTML_TTL_SECONDS = 300;
const STATIC_TTL_SECONDS = 86_400;

type Env = Record<string, string | undefined>;

// proxy.ts reads the TTL on every request: a bad value is reported once per process, not on every page.
let warned = false;

/** HTML_TTL_SECONDS (decision #51: 300 s proposed), a whole number of seconds from 1 to 86400. */
export function htmlTtlSeconds(env: Env = process.env): number {
  const value = env.HTML_TTL_SECONDS;
  if (!value) return DEFAULT_HTML_TTL_SECONDS;
  const seconds = /^[0-9]{1,5}$/.test(value) ? Number(value) : Number.NaN;
  if (seconds >= 1 && seconds <= STATIC_TTL_SECONDS) return seconds;
  if (warned) return DEFAULT_HTML_TTL_SECONDS;
  warned = true;
  console.warn(`web config: HTML_TTL_SECONDS is not a whole number of seconds from 1 to 86400; using ${DEFAULT_HTML_TTL_SECONDS}`);
  return DEFAULT_HTML_TTL_SECONDS;
}

/** The group of a page path such as /en/properties; paths without a locale are private. */
export function pageGroup(pathname: string): PageGroup {
  const [, locale, section = ''] = pathname.split('/');
  if (locale !== 'en' && locale !== 'ar') return 'private';
  if (PUBLIC.has(section)) return 'public';
  if (STATIC.has(section)) return 'static';
  return 'private';
}

export function cacheControl(group: PageGroup, ttlSeconds: number): string {
  switch (group) {
    case 'public':
      return `public, s-maxage=${ttlSeconds}, stale-while-revalidate=${ttlSeconds}`;
    case 'static':
      return `public, s-maxage=${STATIC_TTL_SECONDS}`;
    case 'private':
      return 'private, no-store';
  }
}
