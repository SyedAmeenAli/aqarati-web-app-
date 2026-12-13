import { expect, test } from '../support/test';
import { noticeSeen, seriousAxe } from './browser-api';

// Terms and Privacy in English and Arabic, built from the app's texts (apps/mobile/assets/legal): headings and
// lists, the footer links, the day-long cache, 404 for any other kind, screenshots and axe.
const PAGES = {
  en: {
    dir: 'ltr',
    terms: { title: 'Terms & Conditions', section: 'About Aqarati', footer: 'Terms & Conditions' },
    privacy: { title: 'Privacy Policy', section: 'What we collect', footer: 'Privacy Policy' },
    notFound: 'Page not found',
  },
  ar: {
    dir: 'rtl',
    terms: { title: 'الشروط والأحكام', section: 'عن عقاراتي', footer: 'الشروط والأحكام' },
    privacy: { title: 'سياسة الخصوصية', section: 'ما الذي نجمعه', footer: 'سياسة الخصوصية' },
    notFound: 'الصفحة غير موجودة',
  },
} as const;

for (const locale of ['en', 'ar'] as const) {
  const t = PAGES[locale];

  test.describe(`/${locale}/legal`, () => {
    test.beforeEach(async ({ context }) => {
      await noticeSeen(context);
    });

    for (const kind of ['terms', 'privacy'] as const) {
      test(`${kind}: the app's text with headings and lists, cached for a day`, async ({ page }) => {
        const response = await page.goto(`/${locale}/legal/${kind}`);
        expect(response?.status()).toBe(200);
        expect(response?.headers()['cache-control']).toBe('public, s-maxage=86400');
        expect(response?.headers()['set-cookie']).toBeUndefined();
        await expect(page.locator('html')).toHaveAttribute('dir', t.dir);
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(t[kind].title);
        await expect(page.getByRole('heading', { level: 2, name: t[kind].section })).toBeVisible();
        expect(await page.getByRole('main').getByRole('listitem').count()).toBeGreaterThan(0);
        await expect(page).toHaveTitle(new RegExp(t[kind].title));
        expect(await seriousAxe(page)).toEqual([]);
        await expect(page).toHaveScreenshot(`legal-${kind}-${locale}.png`, { fullPage: true });
      });

      test(`${kind}: the footer link opens it`, async ({ page }) => {
        await page.goto(`/${locale}/loan-calculator`);
        await page.getByRole('contentinfo').getByRole('link', { name: t[kind].footer }).click();
        await expect(page).toHaveURL(new RegExp(`/${locale}/legal/${kind}$`));
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(t[kind].title);
      });
    }

    test('any other kind is not found', async ({ page }) => {
      for (const kind of ['cookies', 'terms.md', 'TERMS']) {
        const response = await page.goto(`/${locale}/legal/${kind}`);
        expect(response?.status(), kind).toBe(404);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(t.notFound);
      }
    });
  });
}
