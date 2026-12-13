import AxeBuilder from '@axe-core/playwright';
import type { Page, Response } from '@playwright/test';
import { expect, test } from '../support/test';
import { API_DOWN_URL, FAKE_RENDERER_URL, NO_RENDERER_URL } from './servers';

// The landing page and the public shell in English and Arabic at phone, tablet and desktop widths. Runs locally
// (playwright.config.ts starts the fake renderer API and the local web servers) and against staging (E2E_BASE_URL):
// the "Latest listings" checks need the fake renderer API, so they run locally only.
const local = !process.env.E2E_BASE_URL;
const WIDTHS = [375, 768, 1280] as const;

const TEXT = {
  en: {
    dir: 'ltr',
    h1: 'Oman’s Premier Real Estate Platform',
    latest: 'Latest listings',
    markets: ['Residential', 'Commercial', 'Agriculture', 'Industrial'],
    services: ['Development & Building', 'Maintenance Services', 'Aqarati Broker', 'Loan Calculator'],
    bottomNav: ['Home', 'Explore', 'Activity', 'Account'],
    topNav: ['Properties', 'Development & Building', 'Maintenance', 'Brokers'],
    menu: 'Menu',
    notice: /Aqarati keeps only what the site needs to work/,
    close: 'Close',
    price: 'OMR 185,000.000',
    broker: 'Aqarati Broker',
    otherLanguage: 'العربية',
  },
  ar: {
    dir: 'rtl',
    h1: 'عقارات موثّقة في عُمان',
    latest: 'أحدث الإعلانات',
    markets: ['سكني', 'تجاري', 'زراعي', 'صناعي'],
    services: ['التطوير والبناء', 'خدمات الصيانة', 'وسيط عقاراتي', 'حاسبة التمويل'],
    bottomNav: ['الرئيسية', 'استكشف', 'النشاط', 'الحساب'],
    topNav: ['العقارات', 'التطوير والبناء', 'الصيانة', 'الوسطاء'],
    menu: 'القائمة',
    notice: /لا تحتفظ عقاراتي إلا بما يحتاجه الموقع ليعمل/,
    close: 'إغلاق',
    price: '١٨٥٬٠٠٠٫٠٠٠',
    broker: 'وسيط عقاراتي',
    otherLanguage: 'English',
  },
} as const;

const LOCALES = ['en', 'ar'] as const;

/** Collects CSP violations the browser reports while the page is open. */
async function watchCsp(page: Page): Promise<string[]> {
  const violations: string[] = [];
  await page.exposeFunction('reportCspViolation', (text: string) => violations.push(text));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as unknown as { reportCspViolation: (text: string) => void }).reportCspViolation(
        `${event.violatedDirective} ${event.blockedURI}`,
      );
    });
  });
  return violations;
}

/** The storage notice is already closed (it has its own test). */
const noticeSeen = (page: Page) =>
  page.addInitScript(() => {
    try {
      localStorage.setItem('aqarati.storageNoticeSeen', '1');
    } catch {
      // Storage off: the notice shows, which the screenshots mask.
    }
  });

function expectPublicHeaders(response: Response | null) {
  expect(response?.status()).toBe(200);
  const headers = response?.headers() ?? {};
  expect(headers['set-cookie']).toBeUndefined();
  expect(headers['cache-control']).toMatch(/^public, s-maxage=\d+, stale-while-revalidate=\d+$/);
  expect(headers['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(headers['content-security-policy']).toMatch(/; report-to csp$/);
  expect(headers['content-security-policy-report-only']).toBe("require-trusted-types-for 'script'; report-to csp");
  expect(headers['reporting-endpoints']).toBe('csp="/_telemetry"');
  expect(headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains; preload');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toBe('camera=(), microphone=(), payment=(), geolocation=(self)');
  expect(headers['cross-origin-opener-policy']).toBe('same-origin');
}

async function expectNoSeriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

for (const locale of LOCALES) {
  const t = TEXT[locale];

  for (const width of WIDTHS) {
    test(`/${locale} at ${width} px: shell, landing, headers, axe and screenshot`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await noticeSeen(page);
      const violations = await watchCsp(page);
      const response = await page.goto(`/${locale}`);
      expectPublicHeaders(response);

      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
      await expect(page.getByRole('banner')).toBeVisible();
      await expect(page.getByRole('main')).toBeVisible();
      await expect(page.getByRole('contentinfo')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.h1);

      // Hero search goes to the search page of this language.
      const search = page.getByRole('main').getByRole('search');
      await expect(search).toHaveAttribute('action', `/${locale}/search`);
      await expect(search.getByRole('searchbox')).toBeVisible();

      const categories = ['residential', 'commercial', 'agriculture', 'industrial'];
      for (const [index, name] of t.markets.entries()) {
        await expect(page.getByRole('main').getByRole('link', { name, exact: true })).toHaveAttribute(
          'href',
          `/${locale}/properties?category=${categories[index]}`,
        );
      }
      for (const name of t.services) {
        await expect(page.getByRole('main').getByRole('link', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })).toBeVisible();
      }

      // Navigation per width: bottom bar on phones, a drawer on tablets, the top bar on desktops.
      const bottomNav = page.getByRole('navigation', { name: locale === 'en' ? 'Quick links' : 'روابط سريعة' });
      const topNav = page.getByRole('navigation', { name: locale === 'en' ? 'Main' : 'القائمة الرئيسية' }).first();
      if (width < 600) {
        await expect(bottomNav).toBeVisible();
        for (const name of t.bottomNav) await expect(bottomNav.getByRole('link', { name })).toBeVisible();
        await expect(bottomNav.getByRole('link', { name: t.bottomNav[0] })).toHaveAttribute('aria-current', 'page');
      } else {
        await expect(bottomNav).toBeHidden();
      }
      if (width >= 600 && width < 1024) {
        const menu = page.getByRole('banner').getByText(t.menu, { exact: true });
        await expect(menu).toBeVisible();
        await menu.click();
        for (const name of t.topNav) await expect(page.getByRole('banner').getByRole('link', { name, exact: true }).first()).toBeVisible();
      }
      if (width >= 1024) {
        await expect(topNav).toBeVisible();
        for (const name of t.topNav) await expect(topNav.getByRole('link', { name, exact: true })).toBeVisible();
        await expect(page.getByRole('banner').getByRole('search')).toHaveAttribute('action', `/${locale}/search`);
      }

      // No horizontal scroll at any width.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);

      // Headings in order: one h1, then h2 / h3 without skipping a level.
      const levels = await page.locator('main :is(h1,h2,h3,h4)').evaluateAll((nodes) => nodes.map((n) => Number(n.tagName[1])));
      expect(levels[0]).toBe(1);
      for (let i = 1; i < levels.length; i++) expect(levels[i]! - levels[i - 1]!).toBeLessThanOrEqual(1);

      await expectNoSeriousAxe(page);
      expect(violations).toEqual([]);

      // Header, hero and tiles: the same on staging and locally (the listings below differ).
      await page.evaluate(() => document.fonts.ready);
      const intro = await page.getByTestId('landing-intro').boundingBox();
      await expect(page).toHaveScreenshot(`landing-${locale}-${width}.png`, {
        fullPage: true,
        clip: { x: 0, y: 0, width, height: Math.ceil((intro?.y ?? 0) + (intro?.height ?? 0)) },
        maxDiffPixels: 200,
      });
    });
  }

  test(`/${locale}: the storage notice shows once and closes`, async ({ page }) => {
    await page.goto(`/${locale}`);
    const notice = page.getByRole('region', { name: locale === 'en' ? 'Storage notice' : 'إشعار التخزين' });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(t.notice);
    await notice.getByRole('button', { name: t.close }).click();
    await expect(notice).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('aqarati.storageNoticeSeen'))).toBe('1');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(notice).toBeHidden();
    // Closing it sets no cookie.
    expect((await page.context().cookies()).map((c) => c.name)).toEqual([]);
  });

  test(`/${locale}: the language switch saves the choice in the browser`, async ({ page, context }) => {
    await noticeSeen(page);
    await page.goto(`/${locale}`);
    const other = locale === 'en' ? 'ar' : 'en';
    await page.getByRole('banner').getByRole('link', { name: t.otherLanguage }).click();
    await expect(page).toHaveURL(new RegExp(`/${other}$`));
    const cookie = (await context.cookies()).find((c) => c.name === 'NEXT_LOCALE');
    expect(cookie?.value).toBe(other);
    expect(cookie?.sameSite).toBe('Lax');
    expect(cookie?.secure).toBe(true);
    expect(cookie?.expires).toBeGreaterThan(Date.now() / 1000 + 360 * 24 * 3600);
    // The next visit to / goes to the chosen language, whatever the browser prefers.
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(`/${other}$`));
  });
}

test('session pages are never stored and never indexed', async ({ request }) => {
  for (const path of ['/en/sign-in', '/ar/signup', '/en/account', '/ar/workspace']) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.headers()['cache-control'], path).toBe('private, no-store');
    expect(response.headers()['set-cookie'], path).toBeUndefined();
    expect(await response.text(), path).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  }
});

test('every public page names its language versions (hreflang) and its canonical URL', async ({ page }) => {
  await page.goto('/ar');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/ar$/);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', /\/en$/);
  await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute('href', /\/ar$/);
  await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveAttribute('href', /\/en$/);
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'ar_OM');
});

test('the web app manifest is served without a cookie', async ({ request }) => {
  const response = await request.get('/manifest.webmanifest');
  expect(response.status()).toBe(200);
  expect(response.headers()['set-cookie']).toBeUndefined();
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: 'Aqarati', short_name: 'Aqarati', start_url: '/', display: 'standalone' });
  expect(manifest.icons.length).toBeGreaterThan(0);
});

test.describe('latest listings from the renderer (local fake API)', () => {
  test.skip(!local, 'needs the local fake renderer API');

  for (const locale of LOCALES) {
    const t = TEXT[locale];

    test(`/${locale} shows the eight newest listings as named cards with prices`, async ({ page, request }) => {
      await noticeSeen(page);
      const response = await page.goto(`/${locale}`);
      expectPublicHeaders(response);
      const section = page.getByRole('region', { name: t.latest });
      await expect(section.getByRole('heading', { level: 2, name: t.latest })).toBeVisible();
      const cards = section.getByRole('article');
      await expect(cards).toHaveCount(8);
      for (const card of await cards.all()) {
        // Each card is named by its title.
        expect(await card.getAttribute('aria-labelledby')).toBeTruthy();
      }
      await expect(cards.first()).toContainText(t.price);
      await expect(section.getByText(t.broker).first()).toBeVisible();
      await expect(cards.first().getByRole('link').first()).toHaveAttribute('href', new RegExp(`^/${locale}/properties/0192f3a1-7b2c-7d4e-9f10-000000000101/listing-1$`));
      await expectNoSeriousAxe(page);
      // Taken from the top of the page, so the sticky header stays above the section.
      await page.evaluate(() => window.scrollTo(0, 0));
      const box = await section.boundingBox();
      await expect(page).toHaveScreenshot(`landing-latest-${locale}.png`, {
        fullPage: true,
        clip: { x: box?.x ?? 0, y: box?.y ?? 0, width: box?.width ?? 0, height: box?.height ?? 0 },
        maxDiffPixels: 200,
      });

      // What the web server sent the API: the renderer token, the page language, its build, no visitor data.
      const calls = (await (await request.get(`${FAKE_RENDERER_URL}/__requests`)).json()) as {
        path: string;
        query: string;
        headers: Record<string, string>;
      }[];
      const call = calls.reverse().find((c) => c.path === '/api/v1/properties' && c.headers['accept-language'] === locale);
      expect(call?.query).toBe('?sort=newest&limit=8');
      expect(call?.headers['x-client']).toMatch(/^web\//);
      expect(call?.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      expect(call?.headers.cookie).toBeUndefined();
      expect(calls.some((c) => c.path === '/api/v1/ads')).toBe(false);
    });
  }
});

test.describe('API down while rendering', () => {
  test.skip(!local, 'needs a local web server whose API is down');

  for (const locale of LOCALES) {
    test(`/${locale} shows the error page with a request id and is never stored`, async ({ page }) => {
      const response = await page.goto(`${API_DOWN_URL}/${locale}`);
      expect(response?.status()).toBe(500);
      expect(response?.headers()['cache-control']).toContain('no-store');
      expect(response?.headers()['cache-control']).not.toContain('public');
      expect(response?.headers()['set-cookie']).toBeUndefined();
      await expect(page.locator('html')).toHaveAttribute('dir', TEXT[locale].dir);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(locale === 'en' ? 'Something went wrong' : 'حدث خطأ ما');
      await expect(page.getByText(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)).toBeVisible();
      await expect(page.getByRole('button', { name: locale === 'en' ? 'Try again' : 'حاول مرة أخرى' })).toBeVisible();
      await expect(page.getByRole('link', { name: locale === 'en' ? 'Go to the home page' : 'الذهاب إلى الصفحة الرئيسية' })).toHaveAttribute('href', `/${locale}`);
      await expectNoSeriousAxe(page);
    });
  }
});

test.describe('renderer not configured (API_INTERNAL_URL not set, as on staging before its wiring)', () => {
  test.skip(!local, 'needs a local web server without the renderer setting');

  for (const locale of LOCALES) {
    test(`/${locale} renders the shell, hero and tiles without "Latest listings"`, async ({ page }) => {
      const response = await page.goto(`${NO_RENDERER_URL}/${locale}`);
      expectPublicHeaders(response);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(TEXT[locale].h1);
      await expect(page.getByTestId('landing-intro')).toBeVisible();
      await expect(page.getByRole('heading', { name: TEXT[locale].latest })).toHaveCount(0);
    });
  }
});
