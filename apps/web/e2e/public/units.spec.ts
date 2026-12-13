import { expect, test } from '../support/test';
import { expectHeadingOrder, headingLevels, preparePublicPages, seriousAxe } from './directory-helpers';
import { BUILT_PROJECT, NO_UNITS_PROJECT, PROJECT } from './servers';

// A project's units and who built it (T365), in English and Arabic against the fake renderer API: the table, the
// filters on the page, "On request", the hidden section and the builder label. Local only.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

const TEXT = {
  en: { units: 'Units', type: 'Type', status: 'Status', apartment: 'Apartment', sold: 'Sold', onRequest: 'On request', builtBy: 'Built by', developedBy: 'Developed by', shown: (n: number) => `${n} of 4 units` },
  ar: { units: 'الوحدات', type: 'النوع', status: 'الحالة', apartment: 'شقة', sold: 'مباعة', onRequest: 'السعر عند الطلب', builtBy: 'تنفيذ', developedBy: 'تطوير', shown: (n: number) => `${'٠١٢٣٤٥٦٧٨٩'[n]} من ٤ وحدة` },
} as const;

const projectPath = (locale: string, project: { id: string; slug: string }) => `/${locale}/projects/${project.id}/${project.slug}`;

test.beforeEach(async ({ context }) => {
  await preparePublicPages(context);
});

for (const locale of ['en', 'ar'] as const) {
  const t = TEXT[locale];

  test(`/${locale}: a developer project lists its units with filters on the page and "Developed by"`, async ({ page }) => {
    const response = await page.goto(projectPath(locale, PROJECT));
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 2, name: t.units })).toBeVisible();
    const rows = page.locator('.units tbody tr');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(1)).toContainText(t.onRequest);
    await expect(rows.nth(0)).not.toContainText(t.onRequest);

    const calls: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/v1/')) calls.push(request.url());
    });
    await page.getByLabel(t.type).selectOption({ label: t.apartment });
    await expect(rows).toHaveCount(3);
    await page.getByLabel(t.status).selectOption({ label: t.sold });
    await expect(rows).toHaveCount(1);
    await expect(page.locator('.units__count')).toHaveText(t.shown(1));
    // Filtering never calls the API again.
    expect(calls).toEqual([]);

    await expect(page.getByRole('heading', { level: 2, name: t.developedBy })).toBeVisible();
    expectHeadingOrder(await headingLevels(page));
    expect(await seriousAxe(page)).toEqual([]);
  });

  test(`/${locale}: a project with no units shows no units section`, async ({ page }) => {
    await page.goto(projectPath(locale, NO_UNITS_PROJECT));
    await expect(page.getByRole('heading', { level: 2, name: t.units })).toHaveCount(0);
    await expect(page.locator('.units')).toHaveCount(0);
  });

  test(`/${locale}: a construction company's project says "Built by", has no units and keeps its JSON-LD`, async ({ page }) => {
    await page.goto(projectPath(locale, BUILT_PROJECT));
    await expect(page.getByRole('heading', { level: 2, name: t.builtBy })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: t.developedBy })).toHaveCount(0);
    await expect(page.locator('.units')).toHaveCount(0);
    const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? '{}');
    expect(ld['@type']).toBe('Place');
    expect(ld.brand).toMatchObject({ '@type': 'Organization', name: 'Builder 01' });
    expect(await seriousAxe(page)).toEqual([]);
  });
}
