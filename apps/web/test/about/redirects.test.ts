import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isLegalKind } from '../../src/features/legal/source';
import {
  ABOUT_ARABIC_FALLBACK,
  ABOUT_FALLBACK,
  ABOUT_LB_RULES,
  ABOUT_PAGES,
  ABOUT_REDIRECTS,
  aboutPath,
  aboutRedirect,
} from '../../src/features/about/about-redirects';

// Every URL of the About site's sitemap (its src/app/sitemap.ts: each path of src/config/routes.ts in English at
// the root and in Arabic under /ar, at commit 282fc14), as paths. Fixed here on purpose: the old site is retired
// in P7, and this list is what search engines know.
const SOURCE_SITEMAP_PATHS = [
  '/', '/ar',
  '/about', '/ar/about',
  '/how-it-works', '/ar/how-it-works',
  '/for-buyers', '/ar/for-buyers',
  '/for-property-owners', '/ar/for-property-owners',
  '/for-agents', '/ar/for-agents',
  '/for-professionals', '/ar/for-professionals',
  '/for-developers', '/ar/for-developers',
  '/for-construction', '/ar/for-construction',
  '/for-design', '/ar/for-design',
  '/verification', '/ar/verification',
  '/aqarati-broker', '/ar/aqarati-broker',
  '/ecosystem', '/ar/ecosystem',
  '/faq', '/ar/faq',
  '/contact', '/ar/contact',
  '/privacy', '/ar/privacy',
  '/cookies', '/ar/cookies',
  '/terms', '/ar/terms',
];

/** The old legal pages: not moved, the web app's /legal pages replace them. */
const LEGAL_PATH = /^(\/ar)?\/(privacy|cookies|terms)$/;

describe('about. redirect map', () => {
  it('covers every path of the old site sitemap, and nothing else', () => {
    expect(SOURCE_SITEMAP_PATHS).toHaveLength(36);
    for (const path of SOURCE_SITEMAP_PATHS) expect(ABOUT_REDIRECTS[path], path).toBeDefined();
    expect(Object.keys(ABOUT_REDIRECTS).sort()).toEqual([...SOURCE_SITEMAP_PATHS].sort());
  });

  it('sends the old legal pages to the one /legal source, Cookies to Privacy', () => {
    const legal = {
      '/privacy': '/en/legal/privacy',
      '/cookies': '/en/legal/privacy',
      '/terms': '/en/legal/terms',
      '/ar/privacy': '/ar/legal/privacy',
      '/ar/cookies': '/ar/legal/privacy',
      '/ar/terms': '/ar/legal/terms',
    };
    for (const [from, to] of Object.entries(legal)) {
      expect(aboutRedirect(from), from).toBe(to);
      expect(aboutRedirect(`${from}/`), `${from}/`).toBe(to);
      expect(isLegalKind(to.split('/').at(-1)!), to).toBe(true);
    }
  });

  it('sends every other English path to /en/about-us and Arabic path to /ar/about-us, page by page', () => {
    expect(ABOUT_REDIRECTS['/']).toBe('/en/about-us');
    expect(ABOUT_REDIRECTS['/ar']).toBe('/ar/about-us');
    expect(ABOUT_REDIRECTS['/faq']).toBe('/en/about-us/faq');
    expect(ABOUT_REDIRECTS['/ar/for-property-owners']).toBe('/ar/about-us/for-property-owners');
    for (const [from, to] of Object.entries(ABOUT_REDIRECTS)) {
      if (LEGAL_PATH.test(from)) continue;
      const arabic = from === '/ar' || from.startsWith('/ar/');
      const page = arabic ? from.slice(3) : from === '/' ? '' : from;
      expect(to, from).toBe(aboutPath(arabic ? 'ar' : 'en', page));
    }
  });

  it('points every target at a page of the web app', () => {
    const app = new URL('../../app/[locale]/(public)/about-us/', import.meta.url);
    expect(existsSync(new URL('page.tsx', app))).toBe(true);
    expect(existsSync(new URL('[page]/page.tsx', app))).toBe(true);
    const targets = Object.values(ABOUT_REDIRECTS);
    const about = targets.filter((to) => /^\/(en|ar)\/about-us(\/|$)/.test(to)).map((to) => to.replace(/^\/(en|ar)\/about-us/, ''));
    expect([...new Set(about)].sort()).toEqual([...ABOUT_PAGES].sort());
    expect(about).toHaveLength(30);
    expect(targets.filter((to) => /^\/(en|ar)\/legal\/(privacy|terms)$/.test(to))).toHaveLength(6);
  });

  it('sends each old path with one trailing slash to its own page', () => {
    expect(aboutRedirect('/about/')).toBe('/en/about-us/about');
    expect(aboutRedirect('/ar/')).toBe('/ar/about-us');
    expect(aboutRedirect('/ar/about/')).toBe('/ar/about-us/about');
    for (const [from, to] of Object.entries(ABOUT_REDIRECTS)) {
      expect(aboutRedirect(from), from).toBe(to);
      expect(aboutRedirect(`${from}/`.replace('//', '/')), `${from}/`).toBe(to);
    }
  });

  it('answers an unknown Arabic path with /ar/about-us and any other unknown path with /en/about-us', () => {
    expect(ABOUT_FALLBACK).toBe('/en/about-us');
    expect(ABOUT_ARABIC_FALLBACK).toBe('/ar/about-us');
    for (const path of ['/ar/blog', '/ar/blog/', '/ar/en/about', '/ar/about//', '/ar/FAQ']) expect(aboutRedirect(path), path).toBe('/ar/about-us');
    for (const path of ['/blog', '/arabic', '/en/about', '/about//', '/ABOUT', '/about?x=1', '']) expect(aboutRedirect(path), path).toBe('/en/about-us');
  });

  it('gives the load balancer one rule per old page (with and without the trailing slash) and the /ar/* fallback', () => {
    const { rules, fallback } = ABOUT_LB_RULES;
    expect(fallback).toBe(ABOUT_FALLBACK);
    expect(rules).toHaveLength(SOURCE_SITEMAP_PATHS.length + 1);
    const paths = rules.flatMap((rule) => rule.paths);
    expect(new Set(paths).size, 'no path in two rules').toBe(paths.length);
    for (const { paths: matched, to } of rules) {
      for (const path of matched) {
        // /ar/* is a prefix: any path under /ar/ that no exact rule matches (exact paths win in a URL map).
        const sample = path.endsWith('/*') ? `${path.slice(0, -1)}no-such-page` : path;
        expect(aboutRedirect(sample), path).toBe(to);
      }
    }
    expect(rules.at(-1)).toEqual({ paths: ['/ar/*'], to: '/ar/about-us' });
  });

  it('is the same table as the load balancer host rule (infra/terraform/modules/load-balancer)', () => {
    const file = new URL('../../../../infra/terraform/modules/load-balancer/about-redirects.json', import.meta.url);
    const terraform = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    expect(terraform, 'run node scripts/about-redirects-json.mjs').toEqual(ABOUT_LB_RULES);
  });
});
