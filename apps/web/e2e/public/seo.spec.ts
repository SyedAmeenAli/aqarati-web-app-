import { expect, test } from '../support/test';
import { EXPIRED_ID, HIDDEN_ID, LISTING, PRODUCTION_URL, SITE_ORIGIN, SITE_URL } from './servers';

// Sitemaps, robots.txt, the app-link files and invite links (T320). Locally on the servers playwright.config.ts
// starts (one with WEB_PUBLIC_ORIGIN and every app-link setting, one in production with the Android settings only);
// against staging (E2E_BASE_URL) only what the staging settings allow: robots disallows everything there.
const local = !process.env.E2E_BASE_URL;
const site = local ? SITE_URL : '';

test('robots.txt disallows everything outside production', async ({ request }) => {
  const response = await request.get('/robots.txt');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/^text\/plain/);
  expect(await response.text()).toMatch(/User-Agent: \*\nDisallow: \/\n/);
});

test('robots.txt in production allows public pages, keeps private paths out and names the sitemap index', async ({ request }) => {
  test.skip(!local, 'needs the local production server');
  const text = await (await request.get(`${PRODUCTION_URL}/robots.txt`)).text();
  expect(text).toContain('Allow: /\n');
  for (const path of ['/*/account', '/*/workspace', '/*/sign-in', '/*/signup', '/*/verify-phone', '/*/forgot', '/*/search', '/api/']) {
    expect(text).toContain(`Disallow: ${path}\n`);
  }
  expect(text).not.toMatch(/Disallow: \/\n/);
  expect(text).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
});

test('the sitemap index lists the static and type files of both languages as XML, without a redirect', async ({ request }) => {
  const response = await request.get(`${site}/sitemap.xml`, { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('application/xml; charset=utf-8');
  expect(response.headers()['cache-control']).toMatch(/^public, s-maxage=\d+, stale-while-revalidate=\d+$/);
  const xml = await response.text();
  const files = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  for (const locale of ['en', 'ar']) {
    for (const type of ['static', 'property', 'professional', 'project', 'provider', 'broker']) {
      expect(files).toContain(`/sitemaps/${type}-${locale}.xml`);
    }
  }
  if (local) expect(xml).toContain(`<loc>${SITE_ORIGIN}/sitemaps/property-en.xml</loc>`);
});

test('every file of the index is reachable as XML', async ({ request }) => {
  const xml = await (await request.get(`${site}/sitemap.xml`)).text();
  for (const [, loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const response = await request.get(`${site}${new URL(loc!).pathname}`, { maxRedirects: 0 });
    expect(response.status(), loc).toBe(200);
    expect(response.headers()['content-type']).toBe('application/xml; charset=utf-8');
    expect(await response.text()).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset /);
  }
});

test('the listing sitemap lists every public listing with hreflang alternates, and never a hidden or expired one', async ({ request }) => {
  test.skip(!local, 'needs the local fake renderer API');
  const xml = await (await request.get(`${SITE_URL}/sitemaps/property-ar.xml`)).text();
  expect(xml.match(/<url>/g)).toHaveLength(8);
  expect(xml).toContain(`<loc>${SITE_ORIGIN}/ar/properties/${LISTING.id}/${LISTING.slug}</loc>`);
  expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="en" href="${SITE_ORIGIN}/en/properties/${LISTING.id}/${LISTING.slug}"/>`);
  expect(xml).toContain(`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}/en/properties/${LISTING.id}/${LISTING.slug}"/>`);
  expect(xml).not.toContain(HIDDEN_ID);
  expect(xml).not.toContain(EXPIRED_ID);
  const statics = await (await request.get(`${SITE_URL}/sitemaps/static-en.xml`)).text();
  expect(statics).toContain(`<loc>${SITE_ORIGIN}/en</loc>`);
  expect(statics).toContain(`<loc>${SITE_ORIGIN}/en/maintenance/plumber</loc>`);
  expect(statics).not.toMatch(/sign-in|account|workspace|search/);
});

test('sitemaps and app-link files say noindex outside production only', async ({ request }) => {
  test.skip(!local, 'needs the local servers');
  expect((await request.get(`${SITE_URL}/sitemap.xml`)).headers()['x-robots-tag']).toBe('noindex, nofollow');
  expect((await request.get(`${SITE_URL}/.well-known/assetlinks.json`)).headers()['x-robots-tag']).toBe('noindex, nofollow');
  expect((await request.get(`${PRODUCTION_URL}/.well-known/assetlinks.json`)).headers()['x-robots-tag']).toBeUndefined();
});

test('an unknown sitemap file is 404', async ({ request }) => {
  expect((await request.get(`${site}/sitemaps/users-en.xml`, { maxRedirects: 0 })).status()).toBe(404);
  expect((await request.get(`${site}/sitemaps/property-en-2.xml`, { maxRedirects: 0 })).status()).toBe(404);
});

test('the app-link files are application/json with no redirect', async ({ request }) => {
  test.skip(!local, 'staging has no app-link settings yet (Mobile T332)');
  const aasa = await request.get(`${SITE_URL}/.well-known/apple-app-site-association`, { maxRedirects: 0 });
  expect(aasa.status()).toBe(200);
  expect(aasa.headers()['content-type']).toBe('application/json');
  const body = (await aasa.json()) as { applinks: { details: { appIDs: string[]; components: { '/': string }[] }[] } };
  expect(body.applinks.details[0]!.appIDs).toEqual(['ABCDE12345.test.aqarati.e2e']);
  expect(body.applinks.details[0]!.components).toContainEqual({ '/': '/ar/properties/*/*' });
  expect(body.applinks.details[0]!.components).toContainEqual({ '/': '/invite/*' });

  const links = await request.get(`${SITE_URL}/.well-known/assetlinks.json`, { maxRedirects: 0 });
  expect(links.status()).toBe(200);
  expect(links.headers()['content-type']).toBe('application/json');
  expect(await links.json()).toEqual([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: 'test.aqarati.e2e', sha256_cert_fingerprints: [Array.from({ length: 32 }, () => 'AB').join(':')] },
    },
  ]);
});

test('without the iOS settings the AASA file is 404 while assetlinks.json is still served', async ({ request }) => {
  test.skip(!local, 'needs the local production server');
  const aasa = await request.get(`${PRODUCTION_URL}/.well-known/apple-app-site-association`, { maxRedirects: 0 });
  expect(aasa.status()).toBe(404);
  expect(await aasa.text()).toBe('');
  expect((await request.get(`${PRODUCTION_URL}/.well-known/assetlinks.json`, { maxRedirects: 0 })).status()).toBe(200);
});

test('without any app-link setting both files answer 404, never a redirect or a page', async ({ request }) => {
  for (const path of ['/.well-known/apple-app-site-association', '/.well-known/assetlinks.json']) {
    const response = await request.get(local ? path : `${site}${path}`, { maxRedirects: 0 });
    // Locally the main server has no app-link settings; staging has none until Mobile T332.
    expect(response.status(), path).toBe(404);
  }
});

test('/invite/<token> redirects to the preferred language', async ({ request }) => {
  const ar = await request.get('/invite/e2e-token_123', { maxRedirects: 0, headers: { 'accept-language': 'ar-OM,ar;q=0.9' } });
  expect(ar.status()).toBe(307);
  expect(new URL(ar.headers()['location']!, 'http://x').pathname).toBe('/ar/invite/e2e-token_123');
  const en = await request.get('/invite/e2e-token_123', { maxRedirects: 0, headers: { 'accept-language': 'en' } });
  expect(new URL(en.headers()['location']!, 'http://x').pathname).toBe('/en/invite/e2e-token_123');
});

test('POST /api/revalidate without a Google token is 401 with no body, even with its settings; GET is not allowed', async ({ request }) => {
  test.skip(!local, 'staging refuses the path at the edge (403), checked by hand');
  // SITE_URL has WEB_SELF_URL and JOBS_SA_EMAIL, so the 401 comes from the token check, not from missing settings.
  const cases: Record<string, string>[] = [{}, { authorization: 'Basic abc' }, { authorization: 'Bearer ' }];
  for (const headers of cases) {
    const post = await request.post(`${SITE_URL}/api/revalidate`, { data: { paths: ['/en'] }, headers });
    expect(post.status(), JSON.stringify(headers)).toBe(401);
    expect(await post.text()).toBe('');
    expect(post.headers()['cache-control']).toBe('private, no-store');
  }
  expect((await request.get(`${SITE_URL}/api/revalidate`, { maxRedirects: 0 })).status()).toBe(405);
});
