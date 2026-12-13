import type { Locale } from '../../lib/locale';
import type { LegalKind } from '../legal/source';

// The About pages moved from the separate About site (English at its root, Arabic under /ar) to /<locale>/about-us,
// except its legal pages, which /<locale>/legal replaces. ABOUT_REDIRECTS is the 301 table of the old host, path by
// path; each old path also matches with one trailing slash (/faq/, /ar/). Any other path under /ar/ goes to the
// Arabic About home, any other path at all to the English one. The load balancer serves ABOUT_LB_RULES, written to
// infra/terraform/modules/load-balancer/about-redirects.json; test/about/redirects.test.ts keeps the file equal to it
// and checks every rule against aboutRedirect. Keep the redirects for at least six months after the switch
// (infra/runbooks/about-cutover.md).

/** The About pages, as the path after /<locale>/about-us ('' for the About home). */
export const ABOUT_PAGES = [
  '',
  '/about',
  '/how-it-works',
  '/for-buyers',
  '/for-property-owners',
  '/for-agents',
  '/for-professionals',
  '/for-developers',
  '/for-construction',
  '/for-design',
  '/verification',
  '/aqarati-broker',
  '/ecosystem',
  '/faq',
  '/contact',
] as const;

export type AboutPage = (typeof ABOUT_PAGES)[number];

/** /<locale>/about-us<page>. */
export const aboutPath = (locale: Locale, page: string) => `/${locale}/about-us${page}`;

/** Where an old path that is not in the table goes: under /ar/ the Arabic About home, otherwise the English one. */
export const ABOUT_FALLBACK = aboutPath('en', '');
export const ABOUT_ARABIC_FALLBACK = aboutPath('ar', '');
/** The load balancer's path pattern of the Arabic fallback. */
const ARABIC_PREFIX = '/ar/*';

/** The old site's legal pages did not move: /<locale>/legal is the one source, and its Privacy page stands in for Cookies. */
const LEGAL_REDIRECTS = [
  ['/privacy', 'privacy'],
  ['/cookies', 'privacy'],
  ['/terms', 'terms'],
] as const satisfies readonly (readonly [string, LegalKind])[];

/** /<locale>/legal/<kind>. */
export const legalPath = (locale: Locale, kind: LegalKind) => `/${locale}/legal/${kind}`;

/** Old path (English at the root, Arabic under /ar), without a trailing slash → new path. */
export const ABOUT_REDIRECTS: Readonly<Record<string, string>> = Object.fromEntries(
  (['en', 'ar'] as const).flatMap((locale) => [
    ...ABOUT_PAGES.map((page) => [locale === 'en' ? page || '/' : `/ar${page}`, aboutPath(locale, page)]),
    ...LEGAL_REDIRECTS.map(([page, kind]) => [locale === 'en' ? page : `/ar${page}`, legalPath(locale, kind)]),
  ]),
);

/** The paths a table entry matches: itself and, except for the root, the same path with one trailing slash. */
export const withTrailingSlash = (path: string): string[] => (path === '/' ? [path] : [path, `${path}/`]);

/** The target of an old path (no query string; the load balancer keeps the query). */
export function aboutRedirect(path: string): string {
  const key = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  if (Object.hasOwn(ABOUT_REDIRECTS, key)) return ABOUT_REDIRECTS[key]!;
  return path.startsWith('/ar/') ? ABOUT_ARABIC_FALLBACK : ABOUT_FALLBACK;
}

export type AboutLbRules = {
  /** One path rule each: exact paths (a page with and without its trailing slash, or the /ar/* prefix) → target. */
  rules: { paths: string[]; to: string }[];
  /** The path matcher's default: every other path. */
  fallback: string;
};

/**
 * The load balancer's rules, generated from the table above (about-redirects.json is this value). Exact paths win
 * over the /ar/* prefix in a URL map, so the prefix catches only the Arabic paths that are not in the table.
 */
export const ABOUT_LB_RULES: AboutLbRules = {
  rules: [
    ...Object.entries(ABOUT_REDIRECTS).map(([from, to]) => ({ paths: withTrailingSlash(from), to })),
    { paths: [ARABIC_PREFIX], to: ABOUT_ARABIC_FALLBACK },
  ],
  fallback: ABOUT_FALLBACK,
};
