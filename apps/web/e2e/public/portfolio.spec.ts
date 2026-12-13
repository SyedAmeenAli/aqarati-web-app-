import { expect, test } from '../support/test';
import { expectHeadingOrder, expectNoContactData, headingLevels, preparePublicPages, seriousAxe } from './directory-helpers';
import { ARCHITECT, FIRM, HOSTILE_FIRM } from './servers';

// A company's portfolio and services, and the directory's speciality filter (T365), in English and Arabic against
// the fake renderer API: the grid, the photo dialog by keyboard, the hidden sections, the filter in the URL. Local only.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

const VILLA_SERVICE = '0192f3a1-7b2c-7d4e-9f10-000000000981';
const TEXT = {
  en: {
    portfolio: 'Portfolio',
    services: 'Services',
    villa: 'Villa construction',
    open: 'Open the photos of Al Khuwair family villa',
    close: 'Close',
    photo: (n: number) => `Photo ${n} of 3`,
    next: 'ArrowRight',
    caption: 'Al Khuwair, Bawshar, Muscat · 2024',
    speciality: 'Speciality',
    apply: 'Apply filters',
    tab: 'Architecture',
  },
  ar: {
    portfolio: 'معرض الأعمال',
    services: 'الخدمات',
    villa: 'بناء الفلل',
    open: 'افتح صور Al Khuwair family villa',
    close: 'إغلاق',
    photo: (n: number) => `صورة ${'٠١٢٣٤٥٦٧٨٩'[n]} من ٣`,
    next: 'ArrowLeft',
    caption: 'الخوير، بوشر، مسقط · ٢٠٢٤',
    speciality: 'التخصص',
    apply: 'تطبيق التصفية',
    tab: 'العمارة',
  },
} as const;

const firmPath = (locale: string, firm: { id: string; slug: string } = FIRM) => `/${locale}/professionals/${firm.id}/${firm.slug}`;

test.beforeEach(async ({ context }) => {
  await preparePublicPages(context);
});

for (const locale of ['en', 'ar'] as const) {
  const t = TEXT[locale];

  test(`/${locale}: the profile shows its services and a portfolio grid with lazy images`, async ({ page }) => {
    const response = await page.goto(firmPath(locale));
    expect(response?.status()).toBe(200);
    expectNoContactData(await response!.text());
    await expect(page.getByRole('heading', { level: 2, name: t.services })).toBeVisible();
    await expect(page.locator('.service-area li').first()).toHaveText(t.villa);
    await expect(page.getByRole('heading', { level: 2, name: t.portfolio })).toBeVisible();
    await expect(page.locator('.portfolio__item')).toHaveCount(2);
    const image = page.locator('.portfolio__image').first();
    await expect(image).toHaveAttribute('loading', 'lazy');
    await expect(image).toHaveAttribute('width', '1280');
    await expect(page.locator('.portfolio__caption').first()).toHaveText(t.caption);
    expectHeadingOrder(await headingLevels(page));
    expect(await seriousAxe(page)).toEqual([]);
  });

  test(`/${locale}: the photo dialog keeps focus inside, moves by arrow keys, closes on Esc and gives focus back`, async ({ page }) => {
    await page.goto(firmPath(locale));
    const opener = page.getByRole('button', { name: t.open });
    await opener.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: t.close })).toBeFocused();
    await expect(dialog.locator('figcaption')).toContainText(t.photo(1));
    await page.keyboard.press(t.next);
    await expect(dialog.locator('figcaption')).toContainText(t.photo(2));
    await page.keyboard.press('End');
    await expect(dialog.locator('figcaption')).toContainText(t.photo(3));
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.closest('dialog') !== null || document.activeElement === document.body)).toBe(true);
    }
    expect(await seriousAxe(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test(`/${locale}: a company with no portfolio and no services shows neither section`, async ({ page }) => {
    await page.goto(firmPath(locale, ARCHITECT));
    await expect(page.getByRole('heading', { level: 2, name: t.portfolio })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: t.services })).toHaveCount(0);
    await expect(page.locator('.portfolio')).toHaveCount(0);
  });

  test(`/${locale}: a portfolio title with HTML is shown as text`, async ({ page }) => {
    await page.goto(firmPath(locale, HOSTILE_FIRM));
    await expect(page.locator('.portfolio__title')).toHaveText('<img src=x onerror="window.__xss = 7"> Tower');
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  test(`/${locale}: the speciality filter appears once a type is picked, stays in the URL and clears with the type`, async ({ page }) => {
    await page.goto(`/${locale}/professionals`);
    await expect(page.getByLabel(t.speciality)).toHaveCount(0);

    await page.goto(`/${locale}/professionals?type=construction`);
    const select = page.getByLabel(t.speciality);
    await expect(select.locator('option')).toHaveCount(4);
    await select.selectOption({ label: t.villa });
    await page.getByRole('button', { name: t.apply }).click();
    await expect(page).toHaveURL(new RegExp(`service_id=${VILLA_SERVICE}`));
    await expect(page.locator('.org-card__name')).toHaveText(['Gulf Builders']);
    await expect(page.getByLabel(t.speciality)).toHaveValue(VILLA_SERVICE);

    // A shared link opens the same filtered list.
    await page.goto(`/${locale}/professionals?type=construction&service_id=${VILLA_SERVICE}`);
    await expect(page.locator('.org-card__name')).toHaveText(['Gulf Builders']);

    await page.getByRole('link', { name: t.tab }).click();
    await expect(page).not.toHaveURL(/service_id=/);
    expect(await seriousAxe(page)).toEqual([]);
  });
}
