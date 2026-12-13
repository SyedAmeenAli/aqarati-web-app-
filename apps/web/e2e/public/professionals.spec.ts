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
  ARCHITECT,
  DEVELOPER,
  FIRM,
  HOSTILE_FIRM,
  HOSTILE_PROJECT,
  MAPS_URL,
  PENDING_PROJECT_ID,
  PROJECT,
  SUSPENDED_FIRM_ID,
  SUSPENDED_PROJECT_ID,
} from './servers';

// The Development & Building directory, firm profiles and project pages in English and Arabic against the fake
// renderer API (fake-renderer-api.mjs): tabs, filters, load more, list / map views, the profile and project pages,
// the 301 for a wrong slug, the 404s, structured data, no contact data in the page source, screenshots and axe.
// The browser's own API calls ("load more", the map) are answered here from the same fake API. Local only.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

const LOCALES = ['en', 'ar'] as const;
const TEXT = {
  en: {
    dir: 'ltr',
    title: 'Development & Building',
    tabs: ['Construction', 'Development', 'Architecture', 'Interior & exterior design'],
    typesLabel: 'Types of professional',
    governorate: 'Governorate',
    wilayat: 'Wilayat',
    area: 'Area',
    service: 'Service',
    dhofar: 'Dhofar',
    salalah: 'Salalah',
    exterior: 'Exterior',
    apply: 'Apply filters',
    clear: 'Clear filters',
    loadMore: 'Load more',
    retry: 'Try again',
    loadError: 'We could not load more. What you see is still here.',
    viewGrid: 'Grid',
    viewList: 'List',
    viewMap: 'Map',
    emptyTitle: 'No firms found',
    notFound: 'Page not found',
    firmType: 'Construction company',
    sunday: 'Sunday',
    hours: 'Contact hours',
    projectsEmpty: 'No projects yet',
    reviewsEmpty: 'No reviews yet',
    engage: 'Request an engagement',
    call: 'Call',
    whatsapp: 'WhatsApp',
    report: 'Report',
    developedBy: 'Developed by',
    viewProfile: 'View profile',
    projectDetails: 'Project details',
    mapLabel: 'Map of professionals',
    mapList: 'Professionals in this area',
    mapError: 'The map could not be loaded.',
  },
  ar: {
    dir: 'rtl',
    title: 'التطوير والبناء',
    tabs: ['المقاولات', 'التطوير العقاري', 'العمارة', 'التصميم الداخلي والخارجي'],
    typesLabel: 'أنواع المهنيين',
    governorate: 'المحافظة',
    wilayat: 'الولاية',
    area: 'المنطقة',
    service: 'الخدمة',
    dhofar: 'ظفار',
    salalah: 'صلالة',
    exterior: 'خارجي',
    apply: 'تطبيق التصفية',
    clear: 'مسح التصفية',
    loadMore: 'عرض المزيد',
    retry: 'حاول مرة أخرى',
    loadError: 'تعذّر تحميل المزيد. ما تراه ما زال أمامك.',
    viewGrid: 'شبكة',
    viewList: 'قائمة',
    viewMap: 'خريطة',
    emptyTitle: 'لا توجد شركات',
    notFound: 'الصفحة غير موجودة',
    firmType: 'شركة مقاولات',
    sunday: 'الأحد',
    hours: 'ساعات التواصل',
    projectsEmpty: 'لا توجد مشاريع بعد',
    reviewsEmpty: 'لا توجد تقييمات بعد',
    engage: 'طلب تعاقد',
    call: 'اتصال',
    whatsapp: 'واتساب',
    report: 'إبلاغ',
    developedBy: 'تطوير',
    viewProfile: 'عرض الملف',
    projectDetails: 'تفاصيل المشروع',
    mapLabel: 'خريطة المهنيين',
    mapList: 'المهنيون في هذه المنطقة',
    mapError: 'تعذّر تحميل الخريطة.',
  },
} as const;

const MUSCAT_ID = '0192a1b2-c3d4-7e5f-8a6b-000000000010';
const firmPath = (locale: string, id: string = FIRM.id, slug: string | null = FIRM.slug) => `/${locale}/professionals/${id}${slug === null ? '' : `/${slug}`}`;
const projectPath = (locale: string, id: string = PROJECT.id, slug: string | null = PROJECT.slug) => `/${locale}/projects/${id}${slug === null ? '' : `/${slug}`}`;

test.beforeEach(async ({ context }) => {
  await preparePublicPages(context);
});

for (const locale of LOCALES) {
  const t = TEXT[locale];

  test.describe(`/${locale}: directory`, () => {
    test('the first page is server HTML with tabs, no cookie and no contact data; the construction tab is the default', async ({ page }) => {
      const response = await page.goto(`/${locale}/professionals`);
      expect(response?.status()).toBe(200);
      expectPublicHeaders(response);
      const html = await response!.text();
      expect(html).toContain('Gulf Builders');
      expectNoContactData(html);
      await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.title);
      const tabs = page.getByRole('navigation', { name: t.typesLabel }).getByRole('link');
      await expect(tabs).toHaveText([...t.tabs]);
      await expect(tabs.first()).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('.org-card')).toHaveCount(12);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `/${locale}/professionals?type=construction`);
      await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute('href', '/ar/professionals?type=construction');
      await expectNoCardOverlap(page);
      expectHeadingOrder(await headingLevels(page));
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('a tab shows its own firms and its own canonical URL', async ({ page }) => {
      await page.goto(`/${locale}/professionals`);
      await page.getByRole('navigation', { name: t.typesLabel }).getByRole('link', { name: t.tabs[2] }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/professionals\\?type=architecture$`));
      await expect(page.locator('.org-card__name')).toHaveText([ARCHITECT.name]);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `/${locale}/professionals?type=architecture`);
      await page.getByRole('navigation', { name: t.typesLabel }).getByRole('link', { name: t.tabs[1] }).click();
      await expect(page.locator('.org-card__name')).toHaveText([DEVELOPER.name]);
    });

    test('filters have labels, narrow the list by place and service, and clear again; a filtered page names its tab as canonical', async ({ page }) => {
      await page.goto(`/${locale}/professionals`);
      await page.getByLabel(t.governorate).selectOption({ label: t.dhofar });
      await page.getByRole('button', { name: t.apply }).click();
      await expect(page).toHaveURL(/governorate_id=0192a1b2-c3d4-7e5f-8a6b-000000000011/);
      await expect(page.locator('.org-card')).toHaveCount(7);
      await expect(page.locator('.org-card__name').first()).toHaveText('Builder 02');
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `/${locale}/professionals?type=construction`);
      // Only the wilayats of the chosen governorate are offered (and "any").
      await expect(page.getByLabel(t.wilayat).locator('option')).toHaveCount(2);
      await page.getByLabel(t.wilayat).selectOption({ label: t.salalah });
      await page.getByRole('button', { name: t.apply }).click();
      await expect(page.getByLabel(t.area)).toBeVisible();
      await expect(page.locator('.org-card')).toHaveCount(7);
      await page.getByRole('link', { name: t.clear }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/professionals\\?type=construction$`));
      await expect(page.locator('.org-card')).toHaveCount(12);

      await page.goto(`/${locale}/professionals?type=interior_exterior`);
      await page.getByLabel(t.service).selectOption({ label: t.exterior });
      await page.getByRole('button', { name: t.apply }).click();
      await expect(page).toHaveURL(/service_type=exterior/);
      await expect(page.locator('.org-card__name')).toHaveText(['Sand and Sea Interiors']);
    });

    test('a filter with no match shows the empty state with a way back', async ({ page }) => {
      const response = await page.goto(`/${locale}/professionals?type=architecture&governorate_id=${MUSCAT_ID}`);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 2, name: t.emptyTitle })).toBeVisible();
      await expect(page.locator('.org-card')).toHaveCount(0);
      expectHeadingOrder(await headingLevels(page));
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('unknown or malformed query values never reach the API and never break the page', async ({ page }) => {
      const before = (await rendererRequests()).length;
      const response = await page.goto(`/${locale}/professionals?type=plumbing&wilayat_id=not-a-uuid&service_type=x&cursor=a%20b&bbox=1`);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('navigation', { name: t.typesLabel }).getByRole('link').first()).toHaveAttribute('aria-current', 'page');
      const sent = (await rendererRequests()).slice(before).filter((request) => request.path === '/api/v1/professionals');
      expect(sent.length).toBeGreaterThan(0);
      for (const request of sent) {
        expect(request.query).toContain('type=construction');
        expect(request.query).not.toMatch(/wilayat_id|service_type|cursor|bbox|plumbing/);
      }
    });

    test('a stale or hand-edited cursor the API refuses (400) shows the first page, on the directory and on a profile; a valid one still pages', async ({ page }) => {
      await page.goto(`/${locale}/professionals`);
      const firstNames = await page.locator('.org-card__name').allTextContents();

      const before = (await rendererRequests()).length;
      const directory = await page.goto(`/${locale}/professionals?type=construction&cursor=stale-cursor`);
      expect(directory?.status()).toBe(200);
      await expect(page.locator('.org-card__name')).toHaveText(firstNames);
      const sent = (await rendererRequests()).slice(before).filter((request) => request.path === '/api/v1/professionals');
      expect(sent.map((request) => new URLSearchParams(request.query).get('cursor'))).toEqual(['stale-cursor', null]);

      const paged = await page.goto(`/${locale}/professionals?type=construction&cursor=o12`);
      expect(paged?.status()).toBe(200);
      await expect(page.locator('.org-card').first()).toBeVisible();
      expect(await page.locator('.org-card__name').first().textContent()).not.toBe(firstNames[0]);

      const profile = await page.goto(`${firmPath(locale)}?projects_cursor=stale-projects&reviews_cursor=stale-reviews`);
      expect(profile?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gulf Builders');
      await expect(page.locator('.review')).toHaveCount(10);
      await expect(page.locator('.review').first().locator('.review__text')).toContainText('<b>Great</b> work.');
      await expect(page.getByRole('heading', { level: 3, name: t.projectsEmpty })).toBeVisible();
    });

    test('load more adds the next page with the API cursor, is busy while it runs, and ends when there is no more', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await page.goto(`/${locale}/professionals`);
      await expect(page.locator('.org-card')).toHaveCount(12);
      api.delayMs = 500;
      const button = page.getByRole('button', { name: t.loadMore });
      await button.click();
      await expect(button).toBeDisabled();
      await button.click({ force: true });
      await expect(page.locator('.org-card')).toHaveCount(16);
      expect(api.calls.filter((call) => call.includes('/professionals?'))).toHaveLength(1);
      expect(api.calls[0]).toMatch(/cursor=o12/);
      await expect(page.getByRole('button', { name: t.loadMore })).toHaveCount(0);
      // The button that had the focus is gone: focus moves to the first new row.
      await expect(page.locator('.org-card').nth(12).getByRole('link').first()).toBeFocused();
      await expectNoCardOverlap(page);
      expect(new Set(await page.locator('.org-card__name').allTextContents()).size).toBe(16);
    });

    test('a failed page keeps the rows, says so and can be retried', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await page.goto(`/${locale}/professionals`);
      api.failures = 1;
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(page.getByRole('status').filter({ hasText: t.loadError })).toBeVisible();
      await expect(page.locator('.org-card')).toHaveCount(12);
      await expect(page.getByRole('button', { name: t.retry })).toBeEnabled();
      await page.getByRole('button', { name: t.retry }).click();
      await expect(page.locator('.org-card')).toHaveCount(16);
      await expect(page.getByRole('status').filter({ hasText: t.loadError })).toHaveCount(0);
    });

    test('the list view is for 600 px and wider; without a Maps key there is no map view', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`/${locale}/professionals`);
      const group = page.getByRole('group').filter({ has: page.getByRole('button', { name: t.viewGrid }) });
      await expect(group.getByRole('button', { name: t.viewGrid })).toHaveAttribute('aria-pressed', 'true');
      await group.getByRole('button', { name: t.viewList }).click();
      await expect(group.getByRole('button', { name: t.viewList })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.card-grid--list')).toBeVisible();
      await expect(group.getByRole('button', { name: t.viewMap })).toHaveCount(0);
      await page.setViewportSize({ width: 375, height: 800 });
      await expect(group.getByRole('button', { name: t.viewList })).toBeHidden();
    });

    test('a directory without the renderer shows the empty state, and an API that is down shows the error page, never stored', async ({ page }) => {
      const none = await page.goto(`http://localhost:3102/${locale}/professionals`);
      expect(none?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 2, name: t.emptyTitle })).toBeVisible();
      const down = await page.goto(`http://localhost:3101/${locale}/professionals`);
      expect(down?.status()).toBe(500);
      expect(down?.headers()['cache-control']).toContain('no-store');
      expect(await page.locator('body').innerText()).not.toMatch(/3198|ECONNREFUSED/);
    });
  });

  test.describe(`/${locale}: directory map view (a web server with a Maps key)`, () => {
    test.use({ baseURL: MAPS_URL });

    test('the map view reads the firms in the visible box (bbox), shows their pins and the list alternative', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await context.route('https://maps.googleapis.com/maps/api/js**', (route) => {
        const callback = new URL(route.request().url()).searchParams.get('callback') ?? '';
        return route.fulfill({ status: 200, contentType: 'text/javascript', body: mapsStub(callback) });
      });
      await page.goto(`/${locale}/professionals`);
      const group = page.getByRole('group').filter({ has: page.getByRole('button', { name: t.viewGrid }) });
      await group.getByRole('button', { name: t.viewMap }).click();
      await expect(group.getByRole('button', { name: t.viewMap })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('region', { name: t.mapLabel })).toBeVisible();
      await expect(page.getByRole('heading', { level: 3, name: t.mapList })).toBeVisible();
      await expect.poll(() => page.evaluate(() => (window as unknown as MapsWindow).__maps.markers.filter((marker) => !marker.gone).length)).toBe(16);
      const first = new URL(api.calls.find((call) => call.includes('bbox'))!);
      expect(first.searchParams.get('type')).toBe('construction');
      expect(first.searchParams.get('bbox')).toBe('52,17,59,25');
      expect(first.searchParams.get('limit')).toBe('50');
      await expect(page.locator('.directory-map__list li')).toHaveCount(16);

      // The visitor moves the map to Muscat: a new box, the pins and the list follow it, and the old pins are gone.
      await page.evaluate(() => {
        const { map } = (window as unknown as MapsWindow).__maps;
        map.box = { w: 57.5, s: 23, e: 59, n: 24 };
        map.fire('idle');
      });
      await expect(page.locator('.directory-map__list li')).toHaveCount(9);
      expect(new URL(api.calls.filter((call) => call.includes('bbox')).at(-1)!).searchParams.get('bbox')).toBe('57.5,23,59,24');
      await expect.poll(() => page.evaluate(() => (window as unknown as MapsWindow).__maps.markers.filter((marker) => !marker.gone).length)).toBe(9);
      expect(await seriousAxe(page)).toEqual([]);
      await group.getByRole('button', { name: t.viewGrid }).click();
      await expect(page.locator('.org-card')).toHaveCount(12);
    });

    test('when the map script cannot load, the list alternative still works', async ({ page, context }) => {
      await installBrowserApi(context);
      await context.route('https://maps.googleapis.com/**', (route) => route.abort());
      await page.goto(`/${locale}/professionals`);
      await page.getByRole('button', { name: t.viewMap }).click();
      await expect(page.getByText(t.mapError)).toBeVisible();
      await expect(page.locator('.directory-map__list li')).toHaveCount(12);
    });
  });

  test.describe(`/${locale}: firm profile`, () => {
    test('shows the firm, its hours, address, empty projects and its reviews, with structured data and no contact data', async ({ page }) => {
      const response = await page.goto(firmPath(locale));
      expect(response?.status()).toBe(200);
      expectPublicHeaders(response);
      expectNoContactData(await response!.text());
      await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gulf Builders');
      await expect(page.locator('.profile__type')).toHaveText(t.firmType);
      await expect(page.locator('.profile__rating')).toContainText(locale === 'en' ? '25' : '٢٥');
      await expect(page.getByRole('img', { name: /4\.5|٤٫٥/ })).toBeVisible();
      await expect(page.getByRole('img', { name: locale === 'en' ? 'Gulf Builders logo' : 'شعار Gulf Builders' })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2, name: t.hours })).toBeVisible();
      await expect(page.locator('.facts tr')).toHaveCount(5);
      await expect(page.locator('.facts tr').first()).toContainText(t.sunday);
      await expect(page.locator('.facts tr').first()).toContainText(locale === 'en' ? '08:00' : '٠٨:٠٠');
      await expect(page.getByRole('heading', { level: 3, name: t.projectsEmpty })).toBeVisible();
      await expect(page.locator('.review')).toHaveCount(10);
      expectHeadingOrder(await headingLevels(page));

      const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
      expect(ld['@type']).toBe('Organization');
      expect(ld.name).toBe('Gulf Builders');
      expect(ld.logo).toMatch(/^https:\/\/media\.example\.test\//);
      expect(ld.address).toMatchObject({ addressCountry: 'OM', addressLocality: locale === 'en' ? 'Bawshar' : 'بوشر' });
      expect(ld.aggregateRating).toEqual({ '@type': 'AggregateRating', ratingValue: 4.5, reviewCount: 25, bestRating: 5, worstRating: 1 });
      expect(JSON.stringify(ld)).not.toMatch(/telephone|email|contact|9000000|Street 12|7654321/i);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', firmPath(locale));
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /^Gulf Builders/);
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('a firm without reviews, projects or hours shows the empty states; a developer lists its projects', async ({ page }) => {
      await page.goto(firmPath(locale, ARCHITECT.id, ARCHITECT.slug));
      await expect(page.getByRole('heading', { level: 3, name: t.projectsEmpty })).toBeVisible();
      await expect(page.getByRole('heading', { level: 3, name: t.reviewsEmpty })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2, name: t.hours })).toHaveCount(0);
      await expect(page.locator('.profile__rating')).toHaveCount(0);
      expect(await seriousAxe(page)).toEqual([]);

      await page.goto(firmPath(locale, DEVELOPER.id, DEVELOPER.slug));
      await expect(page.locator('.project-card')).toHaveCount(3);
      await expectNoCardOverlap(page);
      await expect(page.locator('.project-card__name a').first()).toHaveAttribute('href', projectPath(locale));
      await expect(page.getByRole('heading', { level: 3, name: t.reviewsEmpty })).toBeVisible();
      expectHeadingOrder(await headingLevels(page));
    });

    test('reviews: load more with the API cursor, each has a Report link through sign-in, and text is plain text without contact data', async ({ page, context }) => {
      const api = await installBrowserApi(context);
      await page.goto(firmPath(locale));
      const first = page.locator('.review').first();
      await expect(first.locator('.review__text')).toContainText('<b>Great</b> work.');
      await expect(first.locator('.review__text')).not.toContainText('9123');
      await expect(first.locator('.review__text')).toContainText('•••');
      await expect(first.locator('time')).toHaveAttribute('datetime', /^2026-11-/);
      await expect(first.getByRole('link', { name: new RegExp(t.report) })).toHaveAttribute('href', `/${locale}/sign-in?next=${encodeURIComponent(firmPath(locale))}`);
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(page.locator('.review')).toHaveCount(20);
      await page.getByRole('button', { name: t.loadMore }).click();
      await expect(page.locator('.review')).toHaveCount(25);
      await expect(page.getByRole('button', { name: t.loadMore })).toHaveCount(0);
      await expect(page.locator('.review').nth(20).getByRole('link').first()).toBeFocused();
      expect(api.calls.map((call) => new URL(call).searchParams.get('cursor'))).toEqual(['o10', 'o20']);
      await expect(page.locator('main b')).toHaveCount(0);
    });

    test('signed out, "Request an engagement", Call and WhatsApp open sign-in with this page as the return path', async ({ page }) => {
      await page.goto(firmPath(locale));
      const signIn = `/${locale}/sign-in?next=${encodeURIComponent(firmPath(locale))}`;
      for (const name of [t.engage, t.call, t.whatsapp]) await expect(page.getByRole('link', { name })).toHaveAttribute('href', signIn);
      await page.getByRole('link', { name: t.engage }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=${encodeURIComponent(firmPath(locale))}$`));
    });

    test('text with HTML, a phone number, an email or registration numbers is shown as text with the numbers hidden', async ({ page }) => {
      const errors: string[] = [];
      page.on('dialog', (dialog) => errors.push(dialog.message()));
      const response = await page.goto(firmPath(locale, HOSTILE_FIRM.id, HOSTILE_FIRM.slug));
      expect(response?.status()).toBe(200);
      const html = await response!.text();
      for (const hidden of ['9123 4567', 'hostile.example', '1234567', 'LIC-998877']) expect(html, hidden).not.toContain(hidden);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('<img src=x onerror="window.__xss = 4"> Builders <b>bold</b>');
      await expect(page.locator('.profile__text').first()).toContainText('<script>window.__xss = 5</script>Plain text only.');
      expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
      await expect(page.locator('main img[src="x"], main b')).toHaveCount(0);
      const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
      expect(ld.name).toBe('<img src=x onerror="window.__xss = 4"> Builders <b>bold</b>');
      expect(errors).toEqual([]);
    });
  });

  test.describe(`/${locale}: project`, () => {
    test('shows the project, its place and its developer, with structured data and no contact data', async ({ page }) => {
      const response = await page.goto(projectPath(locale));
      expect(response?.status()).toBe(200);
      expectPublicHeaders(response);
      expectNoContactData(await response!.text());
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bawshar Heights');
      await expect(page.locator('.project__place')).toHaveText(locale === 'en' ? 'Al Khuwair, Bawshar, Muscat' : 'الخوير، بوشر، مسقط');
      await expect(page.getByRole('heading', { level: 2, name: t.projectDetails })).toBeVisible();
      await expect(page.locator('.facts')).toContainText(locale === 'en' ? 'Apartment' : 'شقة');
      await expect(page.getByRole('heading', { level: 2, name: t.developedBy })).toBeVisible();
      await expect(page.locator('.developer-card')).toContainText(DEVELOPER.name);
      await expect(page.getByRole('link', { name: t.viewProfile })).toHaveAttribute('href', `/${locale}/professionals/${DEVELOPER.id}`);
      expectHeadingOrder(await headingLevels(page));

      const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
      expect(ld['@type']).toBe('Place');
      expect(ld.name).toBe('Bawshar Heights');
      expect(ld.brand).toMatchObject({ '@type': 'Organization', name: DEVELOPER.name });
      expect(JSON.stringify(ld)).not.toMatch(/telephone|email|contact|"lat"|"lng"|geo/i);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', projectPath(locale));
      expect(await seriousAxe(page)).toEqual([]);
    });

    test('the developer card leads to the profile (the id alone is sent on with a 301)', async ({ page }) => {
      await page.goto(projectPath(locale));
      await page.getByRole('link', { name: t.viewProfile }).click();
      await expect(page).toHaveURL(new RegExp(`${firmPath(locale, DEVELOPER.id, DEVELOPER.slug)}$`));
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(DEVELOPER.name);
    });

    test('a title with HTML is shown as text', async ({ page }) => {
      const errors: string[] = [];
      page.on('dialog', (dialog) => errors.push(dialog.message()));
      const response = await page.goto(projectPath(locale, HOSTILE_PROJECT.id, HOSTILE_PROJECT.slug));
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('<script>window.__xss = 3</script> Towers <b>bold</b>');
      expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
      expect(errors).toEqual([]);
    });
  });

  test.describe(`/${locale}: slug 301 and 404`, () => {
    test('a wrong or missing slug on a profile or a project answers 301 to the canonical URL, keeping the query', async ({ request }) => {
      for (const [path, canonical] of [
        [firmPath(locale, FIRM.id, 'old-name'), firmPath(locale)],
        [firmPath(locale, FIRM.id, null), firmPath(locale)],
        [projectPath(locale, PROJECT.id, 'old-name'), projectPath(locale)],
        [projectPath(locale, PROJECT.id, null), projectPath(locale)],
      ] as const) {
        const response = await request.get(`${path}?utm_source=x`, { maxRedirects: 0, headers: { host: 'evil.example' } });
        expect(response.status(), path).toBe(301);
        expect(response.headers()['location'], path).toBe(`${canonical}?utm_source=x`);
        expect(response.headers()['cache-control']).toMatch(/^public, s-maxage=\d+/);
        expect(response.headers()['set-cookie']).toBeUndefined();
      }
    });

    test('a suspended firm answers 404 on its profile, and so do its project, a project pending review, an unknown id and a malformed id', async ({ page }) => {
      for (const path of [
        firmPath(locale, SUSPENDED_FIRM_ID, 'x'),
        projectPath(locale, SUSPENDED_PROJECT_ID, 'x'),
        projectPath(locale, PENDING_PROJECT_ID, 'x'),
        firmPath(locale, '0192f3a1-7b2c-7d4e-9f10-0000000009aa', 'x'),
        projectPath(locale, '0192f3a1-7b2c-7d4e-9f10-0000000009ab', 'x'),
      ]) {
        const response = await page.goto(path);
        expect(response?.status(), path).toBe(404);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.notFound);
        await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
      }
      for (const path of [`/${locale}/professionals/not-a-uuid/x`, `/${locale}/projects/123`, `/${locale}/professionals/${FIRM.id.toUpperCase()}/x`]) {
        expect((await page.goto(path))?.status(), path).toBe(404);
      }
      const paths = (await rendererRequests()).map((request) => request.path);
      expect(paths.some((path) => /not-a-uuid|\/projects\/123|[0-9A-F]{8}-/.test(path))).toBe(false);
    });

    test('the 404 page screenshot', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 700 });
      await page.goto(firmPath(locale, SUSPENDED_FIRM_ID, 'x'));
      expect(await seriousAxe(page)).toEqual([]);
      await expect(page).toHaveScreenshot(`professional-404-${locale}.png`, { fullPage: true });
    });
  });

  for (const width of [375, 1280] as const) {
    test(`/${locale} at ${width}px: directory, empty directory, profile and project: no sideways scroll, screenshots`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const shots: [string, string][] = [
        [`/${locale}/professionals`, 'directory'],
        [`/${locale}/professionals?type=architecture&governorate_id=${MUSCAT_ID}`, 'directory-empty'],
        [firmPath(locale), 'profile'],
        [projectPath(locale), 'project'],
      ];
      for (const [path, name] of shots) {
        await page.goto(path);
        await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode().catch(() => {}))));
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
        await expect(page).toHaveScreenshot(`${name}-${locale}-${width}.png`, { fullPage: true });
      }
    });
  }

  test(`/${locale} at 320px (200% zoom of a phone): nothing scrolls sideways, even with long names`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    for (const path of [`/${locale}/professionals`, firmPath(locale), firmPath(locale, HOSTILE_FIRM.id, HOSTILE_FIRM.slug), projectPath(locale, HOSTILE_PROJECT.id, HOSTILE_PROJECT.slug)]) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true);
    }
  });
}
