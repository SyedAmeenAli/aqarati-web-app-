import type { Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { expectHeadingOrder, expectNoCardOverlap, expectNoContactData, expectPublicHeaders, headingLevels, installBrowserApi, preparePublicPages, rendererRequests, seriousAxe } from './directory-helpers';
import { PRODUCTION_URL, RESULTS_MAPS_URL, RESULTS_RENDERER_URL, RESULTS_URL, SITE_ORIGIN } from './servers';

// Property results in English and Arabic against the fake renderer API (fake-renderer-api.mjs: 8 listings plus 52
// residential rentals): server-rendered first page, URL cleaning, filters, load more, the indexing rule, the list /
// map switch and the map area (a Maps stand-in), 429, keyboard use, screenshots and axe. The browser's own API calls
// are answered here from the same fake API. Local only.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

const LOCALES = ['en', 'ar'] as const;
const TEXT = {
  en: {
    dir: 'ltr',
    title: 'Residential properties for rent',
    first: 'Two-bedroom apartment',
    beds: 'Bedrooms',
    priceMin: 'Minimum price (OMR)',
    threePlus: '3 or more',
    apply: 'Apply filters',
    reset: 'Reset filters',
    filters: 'Filters',
    closeFilters: 'Close filters',
    loadMore: 'Load more',
    next: 'Next page',
    empty: 'No properties found',
    limited: 'Too many searches, try again in 30 s',
    viewList: 'List',
    viewMap: 'Map',
    mapLabel: 'Map of results',
    mapError: 'The map could not be loaded. Every result is in the list.',
    clearArea: 'Search everywhere, not only this map area',
    selected: 'Selected on the map',
  },
  ar: {
    dir: 'rtl',
    title: 'عقارات سكنية للإيجار',
    first: 'شقة بغرفتين',
    beds: 'غرف النوم',
    priceMin: 'أدنى سعر (ر.ع.)',
    threePlus: '٣ أو أكثر',
    apply: 'تطبيق التصفية',
    reset: 'إعادة ضبط التصفية',
    filters: 'التصفية',
    closeFilters: 'إغلاق التصفية',
    loadMore: 'عرض المزيد',
    next: 'Next page',
    empty: 'لا توجد عقارات',
    limited: 'عمليات بحث كثيرة، حاول مرة أخرى بعد ٣٠ ث',
    viewList: 'قائمة',
    viewMap: 'خريطة',
    mapLabel: 'خريطة النتائج',
    mapError: 'تعذّر تحميل الخريطة. كل النتائج موجودة في القائمة.',
    clearArea: 'البحث في كل مكان، لا في منطقة الخريطة فقط',
    selected: 'المحدَّد على الخريطة',
  },
} as const;

const RENT = 'category=residential&listing_type=rent';
const BROWSER_PROPERTIES = /^https:\/\/[^/]+\/api\/v1\/properties\?/;
const cards = (page: Page) => page.locator('.results__cards .property-card');

/** A stand-in for the Maps script: a map that reports its box and zoom, can be moved like a visitor would, and markers that can be clicked. */
const mapsStub = (callback: string) => `
window.__maps = { markers: [], map: null, fits: [] };
window.google = { maps: { importLibrary: async (name) => name === 'maps'
  ? { Map: class {
      constructor(element, options) { this.box = { w: 52, s: 17, e: 59, n: 25 }; this.zoom = options.zoom; this.handlers = {}; window.__maps.map = this; setTimeout(() => this.fire('idle'), 20); }
      addListener(event, handler) { (this.handlers[event] ||= []).push(handler); }
      fire(event) { (this.handlers[event] || []).forEach((handler) => handler()); }
      getBounds() { const b = this.box; return { getSouthWest: () => ({ lat: () => b.s, lng: () => b.w }), getNorthEast: () => ({ lat: () => b.n, lng: () => b.e }) }; }
      getZoom() { return this.zoom; }
      fitBounds(b) { window.__maps.fits.push(b); this.box = { w: b.west, s: b.south, e: b.east, n: b.north }; setTimeout(() => this.fire('idle'), 20); }
      setCenter() { window.__maps.fits.push('oman'); this.box = { w: 52, s: 17, e: 59, n: 25 }; }
      setZoom(zoom) { this.zoom = zoom; setTimeout(() => this.fire('idle'), 20); }
      userMove(box, zoom) { this.fire('dragstart'); this.box = box; if (zoom) this.zoom = zoom; this.fire('idle'); }
    } }
  : { Marker: class {
      constructor(options) { this.options = options; this.handlers = []; window.__maps.markers.push(this); }
      setMap() { this.gone = true; }
      addListener(event, handler) { this.handlers.push(handler); }
      click() { this.handlers.forEach((handler) => handler()); }
    } } } };
window[${JSON.stringify(callback)}]();
`;

type MapsWindow = {
  __maps: {
    markers: { gone?: boolean; options: { title: string; label?: object }; click(): void }[];
    fits: unknown[];
    map: { userMove(box: { w: number; s: number; e: number; n: number }, zoom?: number): void };
  };
};

// Zero until the Maps stand-in has loaded.
const liveMarkers = (page: Page) => page.evaluate(() => (window as unknown as Partial<MapsWindow>).__maps?.markers.filter((marker) => !marker.gone).length ?? 0);

async function stubMaps(page: Page) {
  await page.context().route('https://maps.googleapis.com/maps/api/js**', (route) => {
    const callback = new URL(route.request().url()).searchParams.get('callback') ?? '';
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: mapsStub(callback) });
  });
}

test.beforeEach(async ({ context }) => {
  await preparePublicPages(context);
});

for (const locale of LOCALES) {
  const t = TEXT[locale];
  const rentPath = `/${locale}/properties?${RENT}`;

  test.describe(`/${locale}: results`, () => {
    test.use({ baseURL: RESULTS_URL });

    test('Residential → Rent is server HTML with 25 cards, a next page link, its own canonical URL and no contact data', async ({ page }) => {
      const response = await page.goto(rentPath);
      expect(response?.status()).toBe(200);
      expectPublicHeaders(response);
      const html = await response!.text();
      expect(html).toContain(t.first);
      expectNoContactData(html);
      await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.title);
      await expect(cards(page)).toHaveCount(25);
      await expect(cards(page).first().getByRole('link')).toHaveAttribute('href', `/${locale}/properties/0192f3a1-7b2c-7d4e-9f10-000000000103/listing-3`);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', rentPath);
      await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute('href', `/ar/properties?${RENT}`);
      await expect(page.locator('a[rel="next"]')).toHaveAttribute('href', `/${locale}/properties?${RENT}&cursor=o25`);
      // No count: the API gives none.
      await expectNoCardOverlap(page);
      expectHeadingOrder(await headingLevels(page));
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('an unknown parameter or an invalid value redirects to the URL without it, before any API read', async ({ page }) => {
      const before = (await rendererRequests(RESULTS_RENDERER_URL)).length;
      for (const [query, clean] of [
        ['category=boats&listing_type=rent', 'listing_type=rent'],
        [`${RENT}&utm_source=x&beds=99`, RENT],
        [`${RENT}&price_min=%D9%A1%D9%A0%D9%A0`, `${RENT}&price_min=100.000`],
        [`${RENT}&governorate_id=0192a1b2-c3d4-7e5f-8a6b-000000000099`, RENT],
        [`${RENT}&bbox=57.5,23,59,24&cursor=o25`, `${RENT}&bbox=57.5%2C23%2C59%2C24`],
      ]) {
        const response = await page.request.get(`/${locale}/properties?${query}`, { maxRedirects: 0 });
        expect(response.status(), query).toBe(308);
        expect(response.headers()['location'], query).toBe(`/${locale}/properties?${clean}`);
      }
      // The CDN leaves utm_source out of its cache key: that redirect is never kept, so the clean URL still answers
      // its page (a kept redirect would send it to itself). An invalid value of a known parameter is in the key.
      const campaign = await page.request.get(`/${locale}/properties?${RENT}&utm_source=x`, { maxRedirects: 0 });
      expect(campaign.status()).toBe(308);
      expect(campaign.headers()['cache-control']).toBe('private, no-store');
      expect((await page.request.get(`/${locale}/properties?${RENT}`, { maxRedirects: 0 })).status()).toBe(200);
      const invalid = await page.request.get(`/${locale}/properties?category=boats&listing_type=rent`, { maxRedirects: 0 });
      expect(invalid.headers()['cache-control']).toMatch(/^public, s-maxage=/);
      // Other tests read listings meanwhile: only reads with one of these values would be this test's.
      const reads = (await rendererRequests(RESULTS_RENDERER_URL)).slice(before).filter((request) => request.path === '/api/v1/properties' && /boats|utm_source|beds=99|%D9%A1|000000000099|cursor=o25&bbox|bbox=.*cursor/.test(request.query));
      expect(reads).toEqual([]);
    });

    test('filters narrow the results in the URL (Arabic or English digits), survive a reload and reset; a filtered page is not its own canonical', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(rentPath);
      await page.getByLabel(t.beds).selectOption({ label: t.threePlus });
      await page.getByLabel(t.priceMin).fill('١٠٠٠');
      await page.getByRole('button', { name: t.apply }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/properties\\?${RENT}&price_min=1000\\.000&beds=3$`));
      await expect(cards(page)).toHaveCount(14);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', rentPath);
      // Share: the same URL gives the same view.
      await page.reload();
      await expect(cards(page)).toHaveCount(14);
      await expect(page.getByLabel(t.beds)).toHaveValue('3');
      await expect(page.getByLabel(t.priceMin)).toHaveValue('1000');
      await page.getByRole('link', { name: t.reset }).first().click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/properties\\?${RENT}$`));
      await expect(cards(page)).toHaveCount(25);
    });

    test('an empty result shows the empty state with a reset link', async ({ page }) => {
      await page.goto(`/${locale}/properties?category=industrial&listing_type=rent`);
      await expect(page.getByRole('heading', { level: 2, name: t.empty })).toBeVisible();
      await expect(page.locator('.empty-state').getByRole('link', { name: t.reset })).toHaveAttribute('href', `/${locale}/properties?category=industrial&listing_type=rent`);
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('the 26th result: "Load more" reads the next 25 in the browser, without a sign-in token, until there are no more', async ({ page, context }) => {
      const api = await installBrowserApi(context, RESULTS_RENDERER_URL);
      const headers: Record<string, string>[] = [];
      page.on('request', (request) => {
        if (BROWSER_PROPERTIES.test(request.url())) headers.push(request.headers());
      });
      await page.goto(rentPath);
      await expect(cards(page)).toHaveCount(25);
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(cards(page)).toHaveCount(50);
      const call = new URL(api.calls.at(-1)!);
      expect(call.pathname).toBe('/api/v1/properties');
      expect(Object.fromEntries(call.searchParams)).toEqual({ category: 'residential', listing_type: 'rent', cursor: 'o25', limit: '25' });
      expect(headers.at(-1)?.['authorization']).toBeUndefined();
      expect(headers.at(-1)?.['accept-language']).toBe(locale);
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(cards(page)).toHaveCount(53);
      await expect(page.getByRole('button', { name: t.loadMore })).toHaveCount(0);
    });

    test('429: "Load more" says how long to wait (Retry-After), and the cards stay', async ({ page, context }) => {
      await installBrowserApi(context, RESULTS_RENDERER_URL);
      await page.route(BROWSER_PROPERTIES, (route) =>
        route.request().method() === 'OPTIONS'
          ? route.fallback()
          : route.fulfill({
              status: 429,
              headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'X-Request-ID, Retry-After', 'retry-after': '30', 'content-type': 'application/json' },
              body: JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'x', request_id: 'r', details: [] } }),
            }),
      );
      await page.goto(rentPath);
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(page.getByRole('status').filter({ hasText: t.limited })).toBeVisible();
      await expect(cards(page)).toHaveCount(25);
    });

    test('keyboard only: every filter, the cards and "Load more" are reachable; below 1024 px the filters open and close from the keyboard', async ({ page, context }) => {
      await installBrowserApi(context, RESULTS_RENDERER_URL);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(rentPath);
      const reached = new Set<string>();
      for (let i = 0; i < 80 && !reached.has('load-more'); i++) {
        await page.keyboard.press('Tab');
        reached.add(
          await page.evaluate(() => {
            const active = document.activeElement as HTMLElement;
            if (active.id) return active.id;
            if (active.closest('.load-more')) return 'load-more';
            if (active.closest('.property-card')) return 'card';
            if (active.closest('.filters__actions')) return `action:${active.textContent}`;
            return active.tagName;
          }),
        );
      }
      for (const id of ['filter-category', 'filter-listing_type', 'filter-property_type', 'filter-governorate_id', 'filter-wilayat_id', 'filter-price_min', 'filter-price_max', 'filter-beds', 'filter-baths', 'filter-land_min', 'filter-build_min', 'filter-broker', 'filter-sort', `action:${t.apply}`, `action:${t.reset}`, 'card', 'load-more']) {
        expect([...reached], id).toContain(id);
      }
      await page.keyboard.press('Enter');
      await expect(cards(page)).toHaveCount(50);

      await page.setViewportSize({ width: 375, height: 800 });
      const toggle = page.getByRole('button', { name: t.filters, exact: true });
      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator('#filter-category')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toggle).toBeFocused();
      await expect(page.locator('#filter-category')).toBeHidden();
    });

    test('filters: a side panel from 1024 px, a drawer at 768 px, a bottom sheet at 375 px', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(rentPath);
      await expect(page.locator('#filter-category')).toBeVisible();
      await expect(page.getByRole('button', { name: t.filters, exact: true })).toBeHidden();

      await page.setViewportSize({ width: 768, height: 900 });
      await expect(page.locator('#filter-category')).toBeHidden();
      await page.getByRole('button', { name: t.filters, exact: true }).click();
      const drawer = (await page.locator('#filters-panel').boundingBox())!;
      expect(drawer.height).toBeGreaterThanOrEqual(899);
      expect(drawer.width).toBeLessThan(768 * 0.6);
      expect(locale === 'en' ? drawer.x + drawer.width : drawer.x).toBeCloseTo(locale === 'en' ? 768 : 0, 0);
      expect(await seriousAxe(page)).toEqual([]);
      await page.getByRole('button', { name: t.closeFilters }).click();

      await page.setViewportSize({ width: 375, height: 800 });
      await page.getByRole('button', { name: t.filters, exact: true }).click();
      const sheet = (await page.locator('#filters-panel').boundingBox())!;
      expect(sheet.width).toBeCloseTo(375, 0);
      expect(sheet.y + sheet.height).toBeCloseTo(800, 0);
    });

    test('the indexing rule on a production server: Rent is indexable; with beds=3 it is noindex, follow with the category page as canonical', async ({ page }) => {
      await page.goto(`${PRODUCTION_URL}${rentPath}`);
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE_ORIGIN}${rentPath}`);
      await page.goto(`${PRODUCTION_URL}${rentPath}&beds=3`);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE_ORIGIN}${rentPath}`);
      await page.goto(`${PRODUCTION_URL}${rentPath}&view=map`);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
    });

    test('without a Maps key there is no map and no list / map switch', async ({ page }) => {
      await page.goto(rentPath);
      await expect(page.getByRole('region', { name: t.mapLabel })).toHaveCount(0);
      await expect(page.getByRole('button', { name: t.viewMap })).toHaveCount(0);
    });
  });

  test.describe(`/${locale}: results map (a web server with a Maps key)`, () => {
    test.use({ baseURL: RESULTS_MAPS_URL });

    test('from 1024 px the map is beside the list with clustered pins; a pin opens a card', async ({ page, context }) => {
      await installBrowserApi(context, RESULTS_RENDERER_URL);
      await stubMaps(page);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(rentPath);
      const map = page.getByRole('region', { name: t.mapLabel });
      await expect(map).toBeVisible();
      const [list, canvas] = [(await page.locator('.results__list').boundingBox())!, (await map.boundingBox())!];
      expect(locale === 'en' ? canvas.x > list.x : canvas.x < list.x).toBe(true);
      expect(Math.abs(canvas.y - list.y)).toBeLessThan(80);
      // 25 results at zoom 6: the Muscat and the Salalah pins are one cluster each.
      await expect.poll(() => liveMarkers(page)).toBe(2);
      await page.evaluate(() => (window as unknown as MapsWindow).__maps.map.userMove({ w: 58.3, s: 23.5, e: 58.5, n: 23.7 }, 16));
      await expect(page).toHaveURL(/bbox=58\.3%2C23\.5%2C58\.5%2C23\.7$/);
      await expect(cards(page).last()).not.toContainText(locale === 'en' ? 'for rent 52' : 'للإيجار 52');
      await expect(page.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(0);
      await expect.poll(() => liveMarkers(page)).toBeGreaterThan(5);
      await page.evaluate(() => (window as unknown as MapsWindow).__maps.markers.find((marker) => !marker.gone && !marker.options.label)!.click());
      const selected = page.getByRole('region', { name: t.selected });
      await expect(selected.getByRole('link')).toHaveCount(1);
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('moving the map puts its box in the URL (400 ms later) and reloads the results; back restores them, refresh keeps the box', async ({ page, context }) => {
      const api = await installBrowserApi(context, RESULTS_RENDERER_URL);
      await stubMaps(page);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(rentPath);
      await expect.poll(() => liveMarkers(page)).toBe(2);
      await page.evaluate(() => (window as unknown as MapsWindow).__maps.map.userMove({ w: 53.5, s: 16.6, e: 54.5, n: 17.5 }));
      await expect(page).toHaveURL(new RegExp(`\\?${RENT}&bbox=53\\.5%2C16\\.6%2C54\\.5%2C17\\.5$`));
      await expect(cards(page)).toHaveCount(25);
      const call = new URL(api.calls.at(-1)!);
      expect(Object.fromEntries(call.searchParams)).toEqual({ category: 'residential', listing_type: 'rent', bbox: '53.5,16.6,54.5,17.5' });
      // 26 rentals in Salalah: all pins at once, 25 listed, then the 26th from memory.
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(cards(page)).toHaveCount(26);
      expect(api.calls.length).toBe(1);
      await expect(page.getByRole('link', { name: t.clearArea })).toBeVisible();

      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`\\?${RENT}$`));
      await expect(cards(page)).toHaveCount(25);
      await expect(cards(page).first()).toContainText(t.first);
      await expect.poll(() => page.evaluate(() => (window as unknown as Partial<MapsWindow>).__maps?.fits.at(-1))).toBe('oman');

      await page.goForward();
      await expect(cards(page)).toHaveCount(25);
      await expect(cards(page).first()).not.toContainText(t.first);
      await page.reload();
      await expect(cards(page)).toHaveCount(25);
      await expect.poll(() => page.evaluate(() => JSON.stringify((window as unknown as Partial<MapsWindow>).__maps?.fits.at(-1)))).toBe(JSON.stringify({ west: 53.5, south: 16.6, east: 54.5, north: 17.5 }));
    });

    test('below 1024 px a list / map switch: the map view keeps the list under the map', async ({ page, context }) => {
      await installBrowserApi(context, RESULTS_RENDERER_URL);
      await stubMaps(page);
      await page.setViewportSize({ width: 375, height: 800 });
      await page.goto(rentPath);
      await expect(page.getByRole('region', { name: t.mapLabel })).toHaveCount(0);
      await expect(page.getByRole('button', { name: t.viewList })).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: t.viewMap }).click();
      await expect(page).toHaveURL(new RegExp(`\\?${RENT}&view=map$`));
      await expect(page.getByRole('region', { name: t.mapLabel })).toBeVisible();
      await expect(cards(page)).toHaveCount(25);
      expect(await seriousAxe(page)).toEqual([]);
      await page.getByRole('button', { name: t.viewList }).click();
      await expect(page).toHaveURL(new RegExp(`\\?${RENT}$`));
      await expect(page.getByRole('region', { name: t.mapLabel })).toHaveCount(0);
    });

    test('when the Maps script is blocked the map area says so and the list still works', async ({ page, context }) => {
      await installBrowserApi(context, RESULTS_RENDERER_URL);
      await context.route('https://maps.googleapis.com/**', (route) => route.abort());
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(rentPath);
      await expect(page.getByText(t.mapError)).toBeVisible();
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(cards(page)).toHaveCount(50);
    });

    for (const width of [375, 768, 1280, 1440] as const) {
      test(`at ${width}px: no sideways scroll, screenshot`, async ({ page, context }) => {
        await installBrowserApi(context, RESULTS_RENDERER_URL);
        await stubMaps(page);
        await page.setViewportSize({ width, height: 900 });
        await page.goto(rentPath);
        if (width >= 1024) await expect.poll(() => liveMarkers(page)).toBe(2);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await expect(page).toHaveScreenshot(`results-${locale}-${width}.png`);
      });
    }

    test('empty results screenshot', async ({ page, context }) => {
      await installBrowserApi(context, RESULTS_RENDERER_URL);
      await stubMaps(page);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`/${locale}/properties?category=industrial&listing_type=rent`);
      await expect(page.getByRole('heading', { level: 2, name: t.empty })).toBeVisible();
      // The map stays, so the visitor can look elsewhere.
      await expect(page.getByRole('region', { name: t.mapLabel })).toBeVisible();
      await expect(page).toHaveScreenshot(`results-empty-${locale}.png`);
    });
  });
}
