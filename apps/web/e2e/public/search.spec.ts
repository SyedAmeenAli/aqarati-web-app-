import type { Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { answerApi, apiError, noticeSeen, seriousAxe } from './browser-api';

// Global search in English and Arabic: GET /search from the browser (signed out: no Authorization), grouped results
// with See all, the too-short and rate-limited states, the header search, the / shortcut, screenshots and axe.
const PROPERTY_ID = '0192f3a1-7b2c-7d4e-9f10-000000000101';
const COMPANY_ID = '0192f3a1-7b2c-7d4e-9f10-000000001101';
const PROVIDER_ID = '0192f3a1-7b2c-7d4e-9f10-000000002101';

const RESULTS = {
  properties: {
    total: 42,
    items: [
      {
        id: PROPERTY_ID,
        slug: 'four-bedroom-villa-near-the-beach',
        title: 'Four-bedroom villa near the beach',
        price: '185000.000',
        currency: 'OMR',
        category: 'residential',
        listing_type: 'buy',
        property_type: 'villa',
        location: {
          governorate: { id: '0192a1b2-c3d4-7e5f-8a6b-000000000010', name_en: 'Muscat', name_ar: 'مسقط' },
          wilayat: { id: '0192a1b2-c3d4-7e5f-8a6b-000000000020', name_en: 'Bawshar', name_ar: 'بوشر' },
          area: null,
        },
        point: { lat: 23.5957, lng: 58.4085 },
        cover_image_url: null,
        badges: ['verified'],
        beds: 4,
        baths: 5,
        area_sqm: 420,
        land_sqm: 600,
        listed_at: '2026-10-20T06:30:00Z',
      },
    ],
  },
  professionals: {
    total: 1,
    items: [
      {
        id: COMPANY_ID,
        slug: 'example-villa-builders',
        name: 'Example Villa Builders',
        logo_url: null,
        type: 'construction',
        service_type: null,
        rating_avg: 4.5,
        rating_count: 6,
        pins: [],
      },
    ],
  },
  providers: {
    total: 3,
    items: [
      { id: PROVIDER_ID, name: 'Example Cooling Services', logo_url: null, categories: ['ac'], rating_avg: null, rating_count: 0, location: null },
    ],
  },
};

const TEXT = {
  en: {
    dir: 'ltr',
    title: 'Search',
    field: 'Search properties, companies and providers',
    header: 'Search properties',
    properties: 'Properties',
    companies: 'Companies',
    providers: 'Providers',
    seeAll: (n: number) => `See all (${n})`,
    tooShort: 'Type at least 2 characters.',
    noResults: 'Nothing matches “zzzz”.',
    rateLimited: 'Too many searches. Try again in 30 seconds.',
  },
  ar: {
    dir: 'rtl',
    title: 'البحث',
    field: 'ابحث في العقارات والشركات ومزودي الخدمات',
    header: 'ابحث عن العقارات',
    properties: 'العقارات',
    companies: 'الشركات',
    providers: 'مزودو الخدمات',
    seeAll: (n: number) => `عرض الكل (${String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!)})`,
    tooShort: 'اكتب على الأقل ٢ من الأحرف.',
    noResults: 'لا نتائج تطابق «zzzz».',
    rateLimited: 'عمليات بحث كثيرة. حاول مرة أخرى بعد ٣٠ ثانية.',
  },
} as const;

const field = (page: Page, locale: 'en' | 'ar') => page.getByRole('main').getByLabel(TEXT[locale].field);

for (const locale of ['en', 'ar'] as const) {
  const t = TEXT[locale];

  test.describe(`/${locale}/search`, () => {
    test.beforeEach(async ({ context }) => {
      await noticeSeen(context);
    });

    test('grouped results with See all into each directory; noindex; no cookie; the query never in the server page', async ({ page, context }) => {
      const requests = await answerApi(context, '/search', () => ({ status: 200, body: RESULTS }));
      const response = await page.goto(`/${locale}/search?q=villa`);
      expect(response?.status()).toBe(200);
      expect(response?.headers()['cache-control']).toBe('public, s-maxage=300, stale-while-revalidate=300');
      expect(response?.headers()['set-cookie']).toBeUndefined();
      // The server renders the page without the words: none in <main>, and the field arrives empty. (Next.js's own
      // router data elsewhere in the HTML repeats the page URL, query included; that is not page content.)
      const main = /<main[\s\S]*?<\/main>/.exec(await response!.text())?.[0] ?? '';
      expect(main).toContain('id="search-page-field"');
      expect(main).not.toContain('villa');
      expect(main).toMatch(/<input[^>]*id="search-page-field"[^>]*value=""/);
      await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
      // Outside production (the local servers' APP_ENV=development, staging's APP_ENV=staging) links are not followed.
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /nofollow/);
      await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.title);
      await expect(field(page, locale)).toHaveValue('villa');

      const properties = page.getByRole('region', { name: t.properties });
      await expect(properties.getByRole('link', { name: 'Four-bedroom villa near the beach' })).toHaveAttribute(
        'href',
        `/${locale}/properties/${PROPERTY_ID}/four-bedroom-villa-near-the-beach`,
      );
      await expect(properties.getByRole('link', { name: t.seeAll(42) })).toHaveAttribute('href', `/${locale}/properties?q=villa`);
      const companies = page.getByRole('region', { name: t.companies });
      await expect(companies.getByRole('link', { name: 'Example Villa Builders' })).toHaveAttribute(
        'href',
        `/${locale}/professionals/${COMPANY_ID}/example-villa-builders`,
      );
      await expect(companies.getByRole('link', { name: t.seeAll(1) })).toHaveAttribute('href', `/${locale}/professionals?q=villa`);
      const providers = page.getByRole('region', { name: t.providers });
      await expect(providers.getByRole('link', { name: 'Example Cooling Services' })).toHaveAttribute('href', `/${locale}/maintenance/providers/${PROVIDER_ID}`);
      await expect(providers.getByRole('link', { name: t.seeAll(3) })).toHaveAttribute('href', `/${locale}/maintenance?q=villa`);

      expect(requests).toHaveLength(1);
      const sent = new URL(requests[0]!.url());
      expect(sent.searchParams.get('q')).toBe('villa');
      expect(sent.searchParams.get('types')).toBeNull();
      const headers = await requests[0]!.allHeaders();
      expect(headers['authorization']).toBeUndefined();
      expect(headers['accept-language']).toBe(locale);
      expect(await seriousAxe(page)).toEqual([]);
      await expect(page).toHaveScreenshot(`search-${locale}.png`, { fullPage: true });
    });

    test('hostile words stay text: no element, no script, See all links stay on the site with the words encoded', async ({ page, context }) => {
      const words = '<img src=x onerror=alert(1)>';
      const dialogs: string[] = [];
      page.on('dialog', (dialog) => {
        dialogs.push(dialog.message());
        void dialog.dismiss();
      });
      const empty = { total: 0, items: [] };
      let answer: unknown = RESULTS;
      const requests = await answerApi(context, '/search', () => ({ status: 200, body: answer }));
      const response = await page.goto(`/${locale}/search?q=${encodeURIComponent(words)}`);
      // On a deployed host the edge WAF (T313, XSS rule) refuses these words with 403 before they reach the app; the
      // local run checks the app's own escaping below.
      if (process.env.E2E_BASE_URL && response?.status() === 403) return;
      await expect(field(page, locale)).toHaveValue(words);
      await expect.poll(() => requests.length).toBe(1);
      expect(new URL(requests[0]!.url()).searchParams.get('q')).toBe(words);
      const seeAll = page.getByRole('main').getByRole('link', { name: /\(/ });
      await expect(seeAll).toHaveCount(3);
      for (const href of await seeAll.evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))) {
        expect(href.startsWith(`/${locale}/`), href).toBe(true);
        expect(href).not.toMatch(/[<>"' ]/);
        expect(new URLSearchParams(href.split('?')[1]).get('q')).toBe(words);
      }

      answer = { properties: empty, professionals: empty, providers: empty };
      await page.goto(`/${locale}/search?q=${encodeURIComponent(words)}&types=properties`);
      await expect(page.getByRole('main').getByText(words, { exact: false })).toBeVisible();
      await expect(page.locator('img[src="x"]')).toHaveCount(0);
      expect(await page.locator('main img').count()).toBe(0);
      expect(dialogs).toEqual([]);
    });

    test('types= limits the groups', async ({ page, context }) => {
      const requests = await answerApi(context, '/search', () => ({
        status: 200,
        body: { properties: null, professionals: null, providers: RESULTS.providers },
      }));
      await page.goto(`/${locale}/search?q=cool&types=providers,cars`);
      await expect(page.getByRole('region', { name: t.providers })).toBeVisible();
      await expect(page.getByRole('region', { name: t.properties })).toHaveCount(0);
      expect(new URL(requests[0]!.url()).searchParams.get('types')).toBe('providers');
    });

    test('no match: an empty state naming the words', async ({ page, context }) => {
      const empty = { total: 0, items: [] };
      await answerApi(context, '/search', () => ({ status: 200, body: { properties: empty, professionals: empty, providers: empty } }));
      await page.goto(`/${locale}/search?q=zzzz`);
      await expect(page.getByText(t.noResults)).toBeVisible();
    });

    test('one character: "type at least 2 characters", and no call', async ({ page, context }) => {
      const requests = await answerApi(context, '/search', () => ({ status: 200, body: RESULTS }));
      await page.goto(`/${locale}/search?q=v`);
      await expect(page.getByText(t.tooShort)).toBeVisible();
      expect(requests).toHaveLength(0);
      expect(await seriousAxe(page)).toEqual([]);
      await expect(page).toHaveScreenshot(`search-short-${locale}.png`, { fullPage: true });
    });

    test('the API refuses the words as too short (400 TOO_SHORT on query.q): the same message', async ({ page, context }) => {
      await answerApi(context, '/search', () => ({ status: 400, body: apiError(400, 'VALIDATION_FAILED', [{ field: 'query.q', code: 'TOO_SHORT' }]) }));
      await page.goto(`/${locale}/search?q=ab`);
      await expect(page.getByText(t.tooShort)).toBeVisible();
    });

    test('over the rate limit: the wait from Retry-After', async ({ page, context }) => {
      await answerApi(context, '/search', () => ({ status: 429, body: apiError(429, 'RATE_LIMITED'), headers: { 'retry-after': '30' } }));
      await page.goto(`/${locale}/search?q=villa`);
      // Inside the page: Next.js's route announcer is also role="alert".
      await expect(page.getByRole('main').getByRole('alert')).toHaveText(t.rateLimited);
    });

    test('a new search from the page field', async ({ page, context }) => {
      const requests = await answerApi(context, '/search', () => ({ status: 200, body: RESULTS }));
      await page.goto(`/${locale}/search`);
      await field(page, locale).fill('villa');
      await field(page, locale).press('Enter');
      await expect(page).toHaveURL(new RegExp(`/${locale}/search\\?q=villa$`));
      await expect(page.getByRole('region', { name: t.properties })).toBeVisible();
      expect(requests).toHaveLength(1);
    });

    test('/ focuses the page field, but never while typing', async ({ page, context }) => {
      await answerApi(context, '/search', () => ({ status: 200, body: RESULTS }));
      await page.goto(`/${locale}/search`);
      await page.locator('body').click({ position: { x: 5, y: 5 } });
      await page.keyboard.press('/');
      await expect(field(page, locale)).toBeFocused();
      await expect(field(page, locale)).toHaveValue('');
      await page.keyboard.type('a/b');
      await expect(field(page, locale)).toHaveValue('a/b');
    });
  });

  test(`/${locale}: the header search goes to the search page, and / focuses it`, async ({ page, context }) => {
    await noticeSeen(context);
    await answerApi(context, '/search', () => ({ status: 200, body: RESULTS }));
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/${locale}`);
    const header = page.locator('#site-search-top');
    await expect(header).toHaveAttribute('placeholder', t.header);
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('/');
    await expect(header).toBeFocused();
    await page.keyboard.type('villa');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/${locale}/search\\?q=villa$`));
    await expect(page.getByRole('region', { name: t.properties })).toBeVisible();
  });
}
