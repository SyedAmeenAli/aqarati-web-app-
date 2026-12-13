import { expect, test } from '../support/test';
import {
  expectHeadingOrder,
  expectNoCardOverlap,
  expectNoContactData,
  expectPublicHeaders,
  headingLevels,
  installBrowserApi,
  mapsStub,
  preparePublicPages,
  rendererRequests,
  seriousAxe,
  type MapsWindow,
} from './directory-helpers';
import {
  BROKER,
  HOSTILE_BROKER,
  HOSTILE_PROVIDER,
  MAPS_URL,
  NEW_BROKER,
  NO_AREA_PROVIDER,
  PROVIDER,
  SALALAH_PROVIDER,
  SUSPENDED_BROKER_ID,
  SUSPENDED_PROVIDER_ID,
} from './servers';

// The maintenance categories, provider lists and provider profiles, and the Aqarati Broker directory and profiles,
// in English and Arabic against the fake renderer API (fake-renderer-api.mjs): the wilayat filter, load more, the
// map view, the 301 for a wrong slug, the 404s, structured data, no contact data in the page source, screenshots
// and axe. The browser's own API calls are answered from the same fake API. Local only.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

const LOCALES = ['en', 'ar'] as const;
const TEXT = {
  en: {
    dir: 'ltr',
    maintenance: 'Maintenance',
    categories: ['Plumber', 'Pool', 'AC', 'Kitchen'],
    plumbers: 'Plumber providers',
    wilayat: 'Wilayat',
    allWilayats: 'All wilayats',
    salalah: 'Salalah',
    bawshar: 'Bawshar',
    seeb: 'Seeb',
    apply: 'Apply filters',
    clear: 'Clear filters',
    loadMore: 'Load more',
    retry: 'Try again',
    viewGrid: 'Grid',
    viewMap: 'Map',
    emptyTitle: 'No providers here yet',
    emptyAll: 'Approved providers of this service will appear here.',
    emptyFiltered: 'Try another wilayat, or all wilayats.',
    allServices: 'All maintenance services',
    notFound: 'Page not found',
    serviceArea: 'Wilayats served',
    serviceAreaNone: 'No wilayat listed yet.',
    book: 'Book',
    call: 'Call',
    whatsapp: 'WhatsApp',
    reviewsEmpty: 'No reviews yet',
    mapLabel: 'Map of providers',
    mapList: 'Providers in this area',
    brokers: 'Aqarati Brokers',
    badge: 'Aqarati Broker',
    listings: 'Listings',
    listingsEmpty: 'No listings yet',
    reviewsError: 'We could not load the reviews.',
    memberSince: 'Member since',
  },
  ar: {
    dir: 'rtl',
    maintenance: 'الصيانة',
    categories: ['سباك', 'مسابح', 'تكييف', 'مطابخ'],
    plumbers: 'مزوّدو خدمة سباك',
    wilayat: 'الولاية',
    allWilayats: 'كل الولايات',
    salalah: 'صلالة',
    bawshar: 'بوشر',
    seeb: 'السيب',
    apply: 'تطبيق التصفية',
    clear: 'مسح التصفية',
    loadMore: 'عرض المزيد',
    retry: 'حاول مرة أخرى',
    viewGrid: 'شبكة',
    viewMap: 'خريطة',
    emptyTitle: 'لا يوجد مزوّدو خدمة هنا بعد',
    emptyAll: 'سيظهر هنا مزوّدو هذه الخدمة المعتمدون.',
    emptyFiltered: 'جرّب ولاية أخرى أو كل الولايات.',
    allServices: 'كل خدمات الصيانة',
    notFound: 'الصفحة غير موجودة',
    serviceArea: 'الولايات المخدومة',
    serviceAreaNone: 'لم تُذكر أي ولاية بعد.',
    book: 'احجز',
    call: 'اتصال',
    whatsapp: 'واتساب',
    reviewsEmpty: 'لا توجد تقييمات بعد',
    mapLabel: 'خريطة مزوّدي الخدمة',
    mapList: 'مزوّدو الخدمة في هذه المنطقة',
    brokers: 'وسطاء عقاراتي',
    badge: 'وسيط عقاراتي',
    listings: 'الإعلانات',
    listingsEmpty: 'لا توجد إعلانات بعد',
    reviewsError: 'تعذّر تحميل التقييمات.',
    memberSince: 'عضو منذ',
  },
} as const;

const SALALAH_ID = '0192a1b2-c3d4-7e5f-8a6b-000000000023';
const providerPath = (locale: string, id: string = PROVIDER.id, slug: string | null = PROVIDER.slug) => `/${locale}/maintenance/providers/${id}${slug === null ? '' : `/${slug}`}`;
const brokerPath = (locale: string, id: string = BROKER.id, slug: string | null = BROKER.slug) => `/${locale}/brokers/${id}${slug === null ? '' : `/${slug}`}`;
const signInTo = (locale: string, path: string) => `/${locale}/sign-in?next=${encodeURIComponent(path)}`;

test.beforeEach(async ({ context }) => {
  await preparePublicPages(context);
});

for (const locale of LOCALES) {
  const t = TEXT[locale];

  test.describe(`/${locale}: maintenance categories`, () => {
    test('lists the categories from the API with their names and icons, each linking to its providers', async ({ page }) => {
      const response = await page.goto(`/${locale}/maintenance`);
      expect(response?.status()).toBe(200);
      expectPublicHeaders(response);
      expectNoContactData(await response!.text());
      await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.maintenance);
      const links = page.locator('.category-card');
      await expect(links).toHaveText([...t.categories]);
      await expect(links.first()).toHaveAttribute('href', `/${locale}/maintenance/plumber`);
      await expect(page.locator('.category-card .category-icon')).toHaveCount(4);
      await expect(page.locator('.category-icon--wrench')).toHaveCount(1);
      await expect(page.locator('.category-icon--interior')).toHaveCount(1);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `/${locale}/maintenance`);
      await expectNoCardOverlap(page);
      expectHeadingOrder(await headingLevels(page));
      expect(await seriousAxe(page)).toEqual([]);
      await links.first().click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.plumbers);
    });
  });

  test.describe(`/${locale}: maintenance providers`, () => {
    test('the first page is server HTML with no cookie and no contact data; the category page is its own canonical URL', async ({ page }) => {
      const response = await page.goto(`/${locale}/maintenance/plumber`);
      expect(response?.status()).toBe(200);
      expectPublicHeaders(response);
      const html = await response!.text();
      expect(html).toContain(PROVIDER.name);
      expectNoContactData(html);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.plumbers);
      await expect(page.locator('.org-card')).toHaveCount(12);
      await expect(page.locator('.org-card').first().locator('.badge--verified')).toBeVisible();
      await expect(page.locator('.org-card__name a').first()).toHaveAttribute('href', providerPath(locale));
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `/${locale}/maintenance/plumber`);
      await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute('href', '/ar/maintenance/plumber');
      await expectNoCardOverlap(page);
      expectHeadingOrder(await headingLevels(page));
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('the wilayat filter lists only providers serving that wilayat, keeps the category canonical, and clears again', async ({ page }) => {
      await page.goto(`/${locale}/maintenance/plumber`);
      await expect(page.getByLabel(t.wilayat).locator('option').first()).toHaveText(t.allWilayats);
      await page.getByLabel(t.wilayat).selectOption({ label: t.salalah });
      await page.getByRole('button', { name: t.apply }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/maintenance/plumber\\?wilayat_id=${SALALAH_ID}$`));
      await expect(page.locator('.org-card')).toHaveCount(7);
      await expect(page.locator('.org-card__name').first()).toHaveText(SALALAH_PROVIDER.name);
      // Blue Pipe has its office in Muscat and serves Bawshar and Seeb, not Salalah: it is not listed.
      await expect(page.locator('.org-card__name', { hasText: PROVIDER.name })).toHaveCount(0);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `/${locale}/maintenance/plumber`);
      const sent = (await rendererRequests()).filter((request) => request.path === '/api/v1/maintenance/providers').at(-1)!;
      expect(new URLSearchParams(sent.query).get('wilayat_id')).toBe(SALALAH_ID);
      expect(new URLSearchParams(sent.query).get('category')).toBe('plumber');
      await page.getByRole('link', { name: t.clear }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/maintenance/plumber$`));
      await expect(page.locator('.org-card')).toHaveCount(12);
    });

    test('a category with no providers shows the empty state with a link back to the services', async ({ page }) => {
      const response = await page.goto(`/${locale}/maintenance/kitchen`);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 2, name: t.emptyTitle })).toBeVisible();
      await expect(page.getByText(t.emptyAll)).toBeVisible();
      await expect(page.locator('.org-card')).toHaveCount(0);
      const back = page.locator('.empty-state').getByRole('link', { name: t.allServices });
      await expect(back).toHaveAttribute('href', `/${locale}/maintenance`);
      expectHeadingOrder(await headingLevels(page));
      expect(await seriousAxe(page)).toEqual([]);
      await back.click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.maintenance);
    });

    test('a wilayat no provider serves shows the empty state with a way back to all wilayats', async ({ page }) => {
      await page.goto(`/${locale}/maintenance/ac?wilayat_id=${SALALAH_ID}`);
      await expect(page.getByRole('heading', { level: 2, name: t.emptyTitle })).toBeVisible();
      await expect(page.getByText(t.emptyFiltered)).toBeVisible();
      await expect(page.locator('.empty-state').getByRole('link', { name: t.allWilayats })).toHaveAttribute('href', `/${locale}/maintenance/ac`);
    });

    test('an unknown category answers 404 without asking the API for its providers', async ({ page }) => {
      const before = (await rendererRequests()).length;
      for (const path of [`/${locale}/maintenance/roofing`, `/${locale}/maintenance/Plumber`, `/${locale}/maintenance/providers`]) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(404);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.notFound);
      }
      const sent = (await rendererRequests()).slice(before).filter((request) => request.path === '/api/v1/maintenance/providers');
      expect(sent).toEqual([]);
    });

    test('malformed query values never reach the API; a stale cursor shows the first page', async ({ page }) => {
      const before = (await rendererRequests()).length;
      const response = await page.goto(`/${locale}/maintenance/plumber?wilayat_id=not-a-uuid&cursor=a%20b&bbox=1`);
      expect(response?.status()).toBe(200);
      await expect(page.locator('.org-card')).toHaveCount(12);
      const stale = await page.goto(`/${locale}/maintenance/plumber?cursor=stale-cursor`);
      expect(stale?.status()).toBe(200);
      await expect(page.locator('.org-card__name').first()).toHaveText(PROVIDER.name);
      const sent = (await rendererRequests()).slice(before).filter((request) => request.path === '/api/v1/maintenance/providers');
      expect(sent[0]!.query).not.toMatch(/wilayat_id|cursor|bbox/);
      expect(sent.slice(1).map((request) => new URLSearchParams(request.query).get('cursor'))).toEqual(['stale-cursor', null]);
    });

    test('load more adds the next page with the API cursor and ends when there is no more', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await page.goto(`/${locale}/maintenance/plumber`);
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(page.locator('.org-card')).toHaveCount(15);
      await expect(page.getByRole('button', { name: t.loadMore })).toHaveCount(0);
      const call = new URL(api.calls.find((item) => item.includes('/maintenance/providers?'))!);
      expect(call.searchParams.get('category')).toBe('plumber');
      expect(call.searchParams.get('cursor')).toBe('o12');
      await expect(page.locator('.org-card').nth(12).getByRole('link').first()).toBeFocused();
      expect(new Set(await page.locator('.org-card__name').allTextContents()).size).toBe(15);
    });

    test('a failed page keeps the rows and can be retried', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await page.goto(`/${locale}/maintenance/plumber`);
      api.failures = 1;
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(page.locator('.org-card')).toHaveCount(12);
      await page.getByRole('button', { name: t.retry }).click();
      await expect(page.locator('.org-card')).toHaveCount(15);
    });
  });

  test.describe(`/${locale}: maintenance map view (a web server with a Maps key)`, () => {
    test.use({ baseURL: MAPS_URL });

    test('the map view reads the providers of the category in the visible box (bbox) and pins their offices', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await context.route('https://maps.googleapis.com/maps/api/js**', (route) => {
        const callback = new URL(route.request().url()).searchParams.get('callback') ?? '';
        return route.fulfill({ status: 200, contentType: 'text/javascript', body: mapsStub(callback) });
      });
      await page.goto(`/${locale}/maintenance/plumber`);
      await page.getByRole('button', { name: t.viewMap }).click();
      await expect(page.getByRole('region', { name: t.mapLabel })).toBeVisible();
      await expect(page.getByRole('heading', { level: 3, name: t.mapList })).toBeVisible();
      await expect.poll(() => page.evaluate(() => (window as unknown as MapsWindow).__maps.markers.filter((marker) => !marker.gone).length)).toBe(15);
      const first = new URL(api.calls.find((call) => call.includes('bbox'))!);
      expect(first.searchParams.get('category')).toBe('plumber');
      expect(first.searchParams.get('bbox')).toBe('52,17,59,25');
      expect(first.searchParams.get('limit')).toBe('50');
      await page.evaluate(() => {
        const { map } = (window as unknown as MapsWindow).__maps;
        map.box = { w: 57.5, s: 23, e: 59, n: 24 };
        map.fire('idle');
      });
      await expect(page.locator('.directory-map__list li')).toHaveCount(8);
      await expect.poll(() => page.evaluate(() => (window as unknown as MapsWindow).__maps.markers.filter((marker) => !marker.gone).length)).toBe(8);
      expect(await seriousAxe(page)).toEqual([]);
      await page.getByRole('button', { name: t.viewGrid }).click();
      await expect(page.locator('.org-card')).toHaveCount(12);
    });
  });

  test.describe(`/${locale}: provider profile`, () => {
    test('shows the logo, name, categories, wilayats served, rating and reviews, with LocalBusiness data and no contact data', async ({ page }) => {
      const response = await page.goto(providerPath(locale));
      expect(response?.status()).toBe(200);
      expectPublicHeaders(response);
      expectNoContactData(await response!.text());
      await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(PROVIDER.name);
      await expect(page.locator('.profile__logo')).toBeVisible();
      await expect(page.locator('.profile__categories a')).toHaveText([t.categories[0], t.categories[2]]);
      await expect(page.locator('.profile__categories a').first()).toHaveAttribute('href', `/${locale}/maintenance/plumber`);
      await expect(page.locator('.profile__rating')).toContainText(locale === 'en' ? '9' : '٩');
      await expect(page.getByRole('heading', { level: 2, name: t.serviceArea })).toBeVisible();
      await expect(page.locator('.service-area li')).toHaveText([t.bawshar, t.seeb]);
      await expect(page.locator('.review')).toHaveCount(10);
      expectHeadingOrder(await headingLevels(page));

      const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
      expect(ld['@type']).toBe('LocalBusiness');
      expect(ld.name).toBe(PROVIDER.name);
      expect(ld.areaServed).toEqual([
        { '@type': 'AdministrativeArea', name: t.bawshar },
        { '@type': 'AdministrativeArea', name: t.seeb },
      ]);
      expect(ld.aggregateRating).toEqual({ '@type': 'AggregateRating', ratingValue: 4.2, reviewCount: 9, bestRating: 5, worstRating: 1 });
      expect(JSON.stringify(ld)).not.toMatch(/telephone|email|contact|9000000|Street 7|7654321|"geo"/i);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', providerPath(locale));
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('signed out, Book, Call and WhatsApp open sign-in with this page as the return path', async ({ page }) => {
      await page.goto(providerPath(locale));
      for (const name of [t.book, t.call, t.whatsapp]) await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', signInTo(locale, providerPath(locale)));
      await page.getByRole('link', { name: t.book, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=`));
    });

    test('reviews load more with the API cursor', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await page.goto(providerPath(locale));
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(page.locator('.review')).toHaveCount(12);
      await expect(page.getByRole('button', { name: t.loadMore })).toHaveCount(0);
      expect(api.calls.map((call) => new URL(call).pathname)).toEqual([`/api/v1/maintenance/providers/${PROVIDER.id}/reviews`]);
      expect(new URL(api.calls[0]!).searchParams.get('cursor')).toBe('o10');
    });

    test('a provider with no service area, pin, rating or review shows the empty states', async ({ page }) => {
      await page.goto(providerPath(locale, NO_AREA_PROVIDER.id, NO_AREA_PROVIDER.slug));
      await expect(page.getByText(t.serviceAreaNone)).toBeVisible();
      await expect(page.locator('.profile__rating')).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 3, name: t.reviewsEmpty })).toBeVisible();
      const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
      expect(ld).not.toHaveProperty('aggregateRating');
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('text with HTML, a phone number, an email or registration numbers is shown as text with the numbers hidden', async ({ page }) => {
      const response = await page.goto(providerPath(locale, HOSTILE_PROVIDER.id, HOSTILE_PROVIDER.slug));
      expect(response?.status()).toBe(200);
      const html = await response!.text();
      for (const hidden of ['9123 4567', 'hostile.example', '1234567', 'LIC-998877']) expect(html, hidden).not.toContain(hidden);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('<img src=x onerror="window.__xss = 6"> Pipes <b>bold</b>');
      expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
      await expect(page.locator('main img[src="x"], main b')).toHaveCount(0);
    });
  });

  test.describe(`/${locale}: Aqarati Brokers`, () => {
    test('the directory shows broker cards with the Aqarati Broker badge, server HTML, no contact data', async ({ page }) => {
      const response = await page.goto(`/${locale}/brokers`);
      expect(response?.status()).toBe(200);
      expectPublicHeaders(response);
      const html = await response!.text();
      expect(html).toContain(BROKER.name);
      expectNoContactData(html);
      expect(html).not.toContain('9123');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.brokers);
      await expect(page.locator('.org-card')).toHaveCount(12);
      await expect(page.locator('.org-card .badge--broker')).toHaveCount(12);
      await expect(page.locator('.org-card .badge--broker').first()).toHaveText(t.badge);
      await expect(page.locator('.org-card .badge--verified')).toHaveCount(0);
      await expect(page.locator('.org-card__line').first()).toContainText(t.memberSince);
      await expect(page.locator('.org-card__name a').first()).toHaveAttribute('href', brokerPath(locale));
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `/${locale}/brokers`);
      await expect(page.locator('main b')).toHaveCount(0);
      await expectNoCardOverlap(page);
      expectHeadingOrder(await headingLevels(page));
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('load more adds the next brokers; a stale cursor shows the first page', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await page.goto(`/${locale}/brokers`);
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(page.locator('.org-card')).toHaveCount(14);
      await expect(page.getByRole('button', { name: t.loadMore })).toHaveCount(0);
      expect(new URL(api.calls[0]!).searchParams.get('cursor')).toBe('o12');
      const stale = await page.goto(`/${locale}/brokers?cursor=stale-cursor`);
      expect(stale?.status()).toBe(200);
      await expect(page.locator('.org-card__name').first()).toHaveText(BROKER.name);
    });

    test('a broker profile shows the badge, the listings from the server and the seller reviews from the browser, with no contact data', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      const response = await page.goto(brokerPath(locale));
      expect(response?.status()).toBe(200);
      expectPublicHeaders(response);
      const html = await response!.text();
      expectNoContactData(html);
      // The reviews are not part of the server HTML: the browser reads them.
      expect(html).not.toContain('Review text number 2.');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(BROKER.name);
      await expect(page.locator('.profile__head .badge--broker')).toHaveText(t.badge);
      await expect(page.getByRole('heading', { level: 2, name: t.listings })).toBeVisible();
      await expect(page.locator('.property-card')).toHaveCount(2);
      await expect(page.locator('.property-card a').first()).toHaveAttribute('href', `/${locale}/properties/0192f3a1-7b2c-7d4e-9f10-000000000102/listing-2`);
      await expect(page.locator('.review')).toHaveCount(10);
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(page.locator('.review')).toHaveCount(12);
      const reviewCalls = api.calls.map((call) => new URL(call)).filter((url) => url.pathname === `/api/v1/sellers/${BROKER.id}/reviews`);
      expect(reviewCalls.map((url) => url.searchParams.get('cursor'))).toEqual([null, 'o10']);
      for (const name of [t.call, t.whatsapp]) await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', signInTo(locale, brokerPath(locale)));
      expectHeadingOrder(await headingLevels(page));

      const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
      expect(ld).toEqual({ '@context': 'https://schema.org', '@type': 'RealEstateAgent', name: BROKER.name, url: brokerPath(locale), inLanguage: locale });
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', brokerPath(locale));
      const sent = (await rendererRequests()).filter((request) => request.path === '/api/v1/properties').at(-1)!;
      expect(new URLSearchParams(sent.query).get('broker_id')).toBe(BROKER.id);
      // The focus moved to the first new review, and the sticky header does not hide it.
      const focused = await page.evaluate(() => {
        const element = document.activeElement;
        const header = document.querySelector('.site-header');
        if (!element || !header) return null;
        return { inReview: element.closest('.review') !== null, top: element.getBoundingClientRect().top, headerBottom: header.getBoundingClientRect().bottom };
      });
      expect(focused?.inReview).toBe(true);
      expect(focused!.top).toBeGreaterThanOrEqual(focused!.headerBottom);
      // From the top of the page: axe counts a link half under the sticky header (wherever the page is scrolled) as too small.
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('a broker without listings or reviews shows the empty states; failed reviews say so and can be retried', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await page.goto(brokerPath(locale, NEW_BROKER.id, NEW_BROKER.slug));
      await expect(page.getByRole('heading', { level: 3, name: t.listingsEmpty })).toBeVisible();
      await expect(page.getByRole('heading', { level: 3, name: t.reviewsEmpty })).toBeVisible();
      expect(await seriousAxe(page)).toEqual([]);

      api.failures = 1;
      await page.goto(brokerPath(locale));
      await expect(page.getByText(t.reviewsError)).toBeVisible();
      await page.getByRole('button', { name: t.retry }).click();
      await expect(page.locator('.review')).toHaveCount(10);
    });

    test('a display name with HTML or a phone number is shown as text with the number hidden', async ({ page }) => {
      const response = await page.goto(brokerPath(locale, HOSTILE_BROKER.id, HOSTILE_BROKER.slug));
      expect(response?.status()).toBe(200);
      expect(await response!.text()).not.toContain('9123');
      await expect(page.getByRole('heading', { level: 1 })).toContainText('<b>Noor</b>');
      await expect(page.locator('main b')).toHaveCount(0);
    });
  });

  test.describe(`/${locale}: slug 301 and 404`, () => {
    test('a wrong or missing slug on a provider or a broker answers 301 to the canonical URL, keeping the query', async ({ request }) => {
      for (const [path, canonical] of [
        [providerPath(locale, PROVIDER.id, 'old-name'), providerPath(locale)],
        [providerPath(locale, PROVIDER.id, null), providerPath(locale)],
        [brokerPath(locale, BROKER.id, 'old-name'), brokerPath(locale)],
        [brokerPath(locale, BROKER.id, null), brokerPath(locale)],
      ] as const) {
        const response = await request.get(`${path}?utm_source=x`, { maxRedirects: 0 });
        expect(response.status(), path).toBe(301);
        expect(response.headers()['location'], path).toBe(`${canonical}?utm_source=x`);
        expect(response.headers()['cache-control']).toMatch(/^public, s-maxage=\d+/);
        expect(response.headers()['set-cookie']).toBeUndefined();
      }
    });

    test('a suspended provider or broker, an unknown id and a malformed id answer 404', async ({ page }) => {
      for (const path of [
        providerPath(locale, SUSPENDED_PROVIDER_ID, 'x'),
        brokerPath(locale, SUSPENDED_BROKER_ID, 'x'),
        providerPath(locale, '0192f3a1-7b2c-7d4e-9f10-0000000009ac', 'x'),
        brokerPath(locale, '0192f3a1-7b2c-7d4e-9f10-0000000009ad', 'x'),
      ]) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(404);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.notFound);
        await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
      }
      for (const path of [`/${locale}/brokers/not-a-uuid/x`, `/${locale}/maintenance/providers/123`, `/${locale}/brokers/${BROKER.id.toUpperCase()}/x`]) {
        expect((await page.goto(path))?.status(), path).toBe(404);
      }
      const paths = (await rendererRequests()).map((request) => request.path);
      expect(paths.some((path) => /not-a-uuid|\/providers\/123|[0-9A-F]{8}-/.test(path))).toBe(false);
    });
  });

  for (const width of [375, 1280] as const) {
    test(`/${locale} at ${width}px: categories, providers, empty category, provider, brokers and broker: no sideways scroll, screenshots`, async ({ page, context }) => {
      await installBrowserApi(context);
      await page.setViewportSize({ width, height: 900 });
      const shots: [string, string][] = [
        [`/${locale}/maintenance`, 'maintenance'],
        [`/${locale}/maintenance/plumber`, 'providers'],
        [`/${locale}/maintenance/kitchen`, 'providers-empty'],
        [providerPath(locale), 'provider'],
        [`/${locale}/brokers`, 'brokers'],
        [brokerPath(locale), 'broker'],
      ];
      for (const [path, name] of shots) {
        await page.goto(path);
        if (name === 'broker') await expect(page.locator('.review')).toHaveCount(10);
        await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode().catch(() => {}))));
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
        await expect(page).toHaveScreenshot(`${name}-${locale}-${width}.png`, { fullPage: true });
      }
    });
  }

  test(`/${locale} at 320px (200% zoom of a phone): nothing scrolls sideways, even with long names`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    for (const path of [`/${locale}/maintenance`, `/${locale}/maintenance/plumber`, providerPath(locale, HOSTILE_PROVIDER.id, HOSTILE_PROVIDER.slug), `/${locale}/brokers`, brokerPath(locale, HOSTILE_BROKER.id, HOSTILE_BROKER.slug)]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
    }
  });
}
