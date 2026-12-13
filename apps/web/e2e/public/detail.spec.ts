import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { FakeBackend, USER } from '../session/fake-backend';
import { EXPIRED_ID, FAKE_RENDERER_URL, HIDDEN_ID, HOSTILE, LISTING, MEDIA_ORIGIN } from './servers';

// The listing detail page in English and Arabic against the fake renderer API (fake-renderer-api.mjs): the page,
// the 301 for a wrong slug, the 410 for an expired listing, the 404s, the gallery by keyboard, the signed-out
// contact path, the print view, JSON-LD and Open Graph, screenshots and axe. Local only: the ids are the fake API's.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

const LOCALES = ['en', 'ar'] as const;
const TEXT = {
  en: {
    dir: 'ltr',
    title: 'Four-bedroom villa near the beach',
    price: 'OMR 185,000.000',
    place: 'Al Khuwair, Bawshar, Muscat',
    photo: (n: number) => `Photo ${n} of 3`,
    next: 'ArrowRight',
    whatsapp: 'WhatsApp',
    details: 'Property details',
    type: 'Villa',
    gone: 'This listing is no longer available',
    similar: 'See similar listings',
    home: 'Go to the home page',
    notFound: 'Page not found',
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    featured: 'Featured',
  },
  ar: {
    dir: 'rtl',
    title: 'فيلا بأربع غرف قرب الشاطئ',
    price: '١٨٥٬٠٠٠٫٠٠٠',
    place: 'الخوير، بوشر، مسقط',
    photo: (n: number) => `صورة ${'٠١٢٣٤٥٦٧٨٩'[n]} من ٣`,
    next: 'ArrowLeft',
    whatsapp: 'واتساب',
    details: 'تفاصيل العقار',
    type: 'فيلا',
    gone: 'هذا الإعلان لم يعد متاحاً',
    similar: 'عرض إعلانات مشابهة',
    home: 'الذهاب إلى الصفحة الرئيسية',
    notFound: 'الصفحة غير موجودة',
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    signIn: 'تسجيل الدخول',
    featured: 'مميّز',
  },
} as const;

const detailPath = (locale: string, id = LISTING.id, slug: string | null = LISTING.slug) =>
  `/${locale}/properties/${id}${slug === null ? '' : `/${slug}`}`;

/** Each photo is a flat colour with its number, served for the fake media host (allowed by the CSP img-src). */
const COLOURS = ['#2f6f5e', '#8a5a2b', '#3d4f8f'];
test.beforeEach(async ({ context }) => {
  await context.route(`${MEDIA_ORIGIN}/**`, (route) => {
    const n = Number(/\/p(\d)\//.exec(route.request().url())?.[1] ?? 0);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="853"><rect width="100%" height="100%" fill="${COLOURS[n]}"/><text x="640" y="460" font-size="160" text-anchor="middle" fill="#fff">${n + 1}</text></svg>`;
    return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
  });
  await context.addInitScript(() => {
    try {
      localStorage.setItem('aqarati.storageNoticeSeen', '1');
    } catch {
      // Storage off: the notice shows.
    }
  });
});

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

const rendererPaths = async () =>
  ((await (await fetch(`${FAKE_RENDERER_URL}/__requests`)).json()) as { path: string }[]).map((request) => request.path);

for (const locale of LOCALES) {
  const t = TEXT[locale];

  test(`/${locale}: the listing page with facts, place, seller card, JSON-LD and Open Graph, and no contact details`, async ({ page }) => {
    const response = await page.goto(detailPath(locale));
    expect(response?.status()).toBe(200);
    const headers = response?.headers() ?? {};
    expect(headers['cache-control']).toMatch(/^public, s-maxage=\d+, stale-while-revalidate=\d+$/);
    expect(headers['set-cookie']).toBeUndefined();
    await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.title);
    await expect(page.locator('.listing__price')).toContainText(t.price);
    await expect(page.locator('.listing__place')).toHaveText(t.place);
    await expect(page.getByRole('table')).toContainText(t.type);
    await expect(page.getByRole('heading', { level: 2, name: t.details })).toBeVisible();
    await expect(page.locator('.listing__badges .badge--featured')).toHaveText(t.featured);

    const html = await response!.text();
    for (const banned of ['96890000001', '+968', 'Sample Lister', 'tel:', 'wa.me', 'mailto:']) expect(html, banned).not.toContain(banned);
    expect(html).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/);

    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
    expect(ld['@type']).toBe('RealEstateListing');
    expect(ld.offers).toEqual({ '@type': 'Offer', price: '185000.000', priceCurrency: 'OMR' });
    expect(ld.image).toHaveLength(3);
    expect(JSON.stringify(ld)).not.toMatch(/Person|telephone|email|contact/);

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', detailPath(locale));
    await expect(page.locator('link[rel="alternate"][hreflang="ar"]')).toHaveAttribute('href', detailPath('ar'));
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', new RegExp(`^${t.title}`));
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/p0\/w640\.webp$/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    expect(await seriousAxe(page)).toEqual([]);
  });

  test(`/${locale}: a listing that is not featured shows no Featured badge`, async ({ page }) => {
    const response = await page.goto(detailPath(locale, '0192f3a1-7b2c-7d4e-9f10-000000000102', 'listing-2'));
    expect(response?.status()).toBe(200);
    await expect(page.locator('.listing__badges')).toBeVisible();
    await expect(page.locator('.listing__badges .badge--featured')).toHaveCount(0);
  });

  test(`/${locale}: a wrong or missing slug answers 301 to the canonical URL`, async ({ request }) => {
    for (const slug of ['old-title', null]) {
      const response = await request.get(detailPath(locale, LISTING.id, slug), { maxRedirects: 0 });
      expect(response.status(), String(slug)).toBe(301);
      expect(response.headers()['location']).toBe(detailPath(locale));
      expect(response.headers()['cache-control']).toMatch(/^public, s-maxage=\d+/);
    }
  });

  test(`/${locale}: the 301 keeps the query and never names a host the visitor sent`, async ({ request }) => {
    const response = await request.get(`${detailPath(locale, LISTING.id, 'old-title')}?utm_source=x`, {
      maxRedirects: 0,
      headers: { host: 'evil.example' },
    });
    expect(response.status()).toBe(301);
    expect(response.headers()['location']).toBe(`${detailPath(locale)}?utm_source=x`);
  });

  test(`/${locale}: an expired listing answers 410 with links to similar listings and the home page`, async ({ page }) => {
    const response = await page.goto(detailPath(locale, EXPIRED_ID, 'anything'));
    expect(response?.status()).toBe(410);
    expect(response?.headers()['cache-control']).toMatch(/^public, s-maxage=\d+/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.gone);
    await expect(page.getByRole('link', { name: t.similar })).toHaveAttribute('href', `/${locale}/properties?category=residential&listing_type=rent`);
    await expect(page.getByRole('link', { name: t.home, exact: true }).last()).toHaveAttribute('href', `/${locale}`);
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`gone-${locale}.png`, { fullPage: true });
  });

  test(`/${locale}: a hidden listing and a non-UUID id answer 404, the second without an API call`, async ({ page }) => {
    const hidden = await page.goto(detailPath(locale, HIDDEN_ID, 'x'));
    expect(hidden?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.notFound);
    const notUuid = await page.goto(`/${locale}/properties/not-a-uuid/x`);
    expect(notUuid?.status()).toBe(404);
    expect((await rendererPaths()).some((path) => path.includes('not-a-uuid'))).toBe(false);
  });

  test(`/${locale}: the gallery moves by keyboard in reading direction`, async ({ page }) => {
    await page.goto(detailPath(locale));
    const stage = page.locator('.gallery__stage');
    const image = page.locator('.gallery__image');
    await expect(image).toHaveAttribute('srcset', /\/p0\/w640\.webp 640w, .*\/p0\/w1280\.webp 1280w$/);
    await stage.focus();
    await page.keyboard.press(t.next);
    await expect(page.getByRole('status').filter({ hasText: t.photo(2) })).toBeVisible();
    await expect(image).toHaveAttribute('src', /\/p1\/w1280\.webp$/);
    await page.keyboard.press('End');
    await expect(page.getByRole('status').filter({ hasText: t.photo(3) })).toBeVisible();
    await page.keyboard.press('Home');
    await expect(page.getByRole('status').filter({ hasText: t.photo(1) })).toBeVisible();
  });

  test(`/${locale}: signed out, WhatsApp opens sign-in with this listing as the return path, then comes back`, async ({ page, context, baseURL }) => {
    await new FakeBackend(new URL(baseURL!).origin).install(context);
    await page.goto(detailPath(locale));
    await page.getByRole('link', { name: t.whatsapp }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=${encodeURIComponent(detailPath(locale))}$`));
    await page.getByLabel(t.email).fill(USER.email);
    await page.getByLabel(t.password, { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: t.signIn }).click();
    await expect(page).toHaveURL(new RegExp(`${detailPath(locale)}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.title);
  });

  test(`/${locale}: the print view has the first photo, the facts and the description, without contacts or map`, async ({ page }) => {
    await page.goto(detailPath(locale));
    // Away from the first photo, as a visitor may be before printing.
    await page.locator('.gallery__stage').focus();
    await page.keyboard.press('End');
    await expect(page.locator('.gallery__image')).toHaveAttribute('src', /\/p2\/w1280\.webp$/);
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.gallery__image')).toBeVisible();
    await expect(page.locator('.gallery__image')).toHaveAttribute('src', /\/p0\/w1280\.webp$/);
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.locator('.listing__description')).toBeVisible();
    for (const hidden of ['.listing-actions', '.listing-seller', '.gallery__controls', '.listing__tools', '.site-header', '.site-footer', '.bottom-nav']) {
      await expect(page.locator(hidden).first(), hidden).toBeHidden();
    }
    await expect(page.getByRole('link', { name: t.whatsapp })).toBeHidden();
  });

  test(`/${locale}: a title and description with HTML are shown as text`, async ({ page }) => {
    const errors: string[] = [];
    page.on('dialog', (dialog) => errors.push(dialog.message()));
    const response = await page.goto(detailPath(locale, HOSTILE.id, HOSTILE.slug));
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('<script>window.__xss = 1</script> Flat <b>bold</b>');
    await expect(page.locator('.listing__description')).toHaveText('<img src=x onerror="window.__xss = 2">Plain text only.');
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    await expect(page.locator('main img[src="x"], main b')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  for (const width of [375, 1280] as const) {
    test(`/${locale} at ${width}px: screenshot`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(detailPath(locale));
      await expect(page.locator('.gallery__image')).toHaveJSProperty('complete', true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page).toHaveScreenshot(`detail-${locale}-${width}.png`, { fullPage: true });
    });
  }
}
