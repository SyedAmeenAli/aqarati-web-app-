import { expect, test } from '../support/test';
import { preparePublicPages } from '../public/directory-helpers';
import { FIRM } from '../public/servers';
import { formatDay } from '../../src/lib/format';
import { BookingsBackend, IDS, NOW } from './fake-bookings';
import { firmPath, openSessionPage, openSignedIn, seriousAxe, TEXTS, UUID } from './helpers';

// Request an engagement on a professional's page and the engagement page `/<l>/engagements/[id]` (T324), EN + AR,
// against the browser stand-ins: the app's request (an optional note up to 300 characters, one Idempotency-Key per
// intent), an open engagement explained, the client's cancel while it waits, and Write a review inside the review
// window. Synthetic data only.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

let backend: BookingsBackend;

test.beforeEach(async ({ context, baseURL, page }) => {
  await page.clock.install({ time: NOW });
  await preparePublicPages(context);
  backend = new BookingsBackend(new URL(baseURL!).origin);
  await backend.install(context);
});

for (const locale of ['en', 'ar'] as const) {
  const t = TEXTS[locale];
  const r = t.engagementRequest;
  const e = t.engagementPage;
  const engagementPath = (id: string) => `/${locale}/engagements/${id}`;

  test(`/${locale} professional page signed out: the request is a sign-in link`, async ({ page }) => {
    await page.goto(firmPath(locale));
    await expect(page.getByRole('link', { name: t.professionals.engage })).toHaveAttribute('href', `/${locale}/sign-in?next=${encodeURIComponent(firmPath(locale))}`);
  });

  test(`/${locale} professional page: request an engagement with a note, then the engagement page`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openSignedIn(page, locale, firmPath(locale));
    const open = page.getByRole('button', { name: t.professionals.engage });
    await open.click();
    await expect(open).toHaveAttribute('aria-expanded', 'true');
    const form = page.getByRole('region', { name: r.title });
    await expect(form.getByText(r.body.replace('{name}', FIRM.name))).toBeVisible();
    await form.getByLabel(r.note).fill(' Villa extension in Bawshar. ');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(form).toHaveScreenshot(`engagement-request-${locale}.png`);
    backend.postDelayMs = 600;
    await form.getByRole('button', { name: r.send }).dblclick();
    await expect(page).toHaveURL(new RegExp(`/${locale}/engagements/[0-9a-f-]{36}$`));
    const posts = backend.callsTo('POST', `/professionals/${FIRM.id}/engagements`);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.idempotencyKey).toMatch(UUID);
    expect(posts[0]!.body).toEqual({ note: 'Villa extension in Bawshar.' });
    await expect(page.getByText(e.lines.requested.replace('{day}', formatDay('2026-12-18T08:00:00Z', locale)))).toBeVisible();
  });

  test(`/${locale} professional page: an open engagement already exists`, async ({ page }) => {
    await openSignedIn(page, locale, firmPath(locale));
    await page.getByRole('button', { name: t.professionals.engage }).click();
    backend.queue('POST /professionals/{id}/engagements', { status: 409, body: { error: { code: 'CONFLICT', message: 'x', request_id: 'req-2', details: [] } } });
    const form = page.getByRole('region', { name: r.title });
    await form.getByRole('button', { name: r.send }).click();
    await expect(form.getByRole('alert')).toContainText(r.problems.open.replace('{name}', FIRM.name).split('.')[0]!);
    await expect(page).toHaveURL(new RegExp(`${firmPath(locale)}$`));
  });

  test(`/${locale}/engagements/[id]: the client cancels a waiting request`, async ({ page }) => {
    await openSessionPage(page, locale, engagementPath(IDS.engagementRequested));
    await expect(page.getByRole('heading', { level: 1, name: FIRM.name })).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`engagement-requested-${locale}.png`, { fullPage: true });
    await page.getByRole('button', { name: e.cancel }).click();
    await page.getByRole('dialog', { name: e.cancelTitle }).getByRole('button', { name: e.cancelConfirm }).click();
    await expect(page.getByRole('status').filter({ hasText: e.cancelled })).toBeVisible();
    expect(backend.callsTo('PATCH', `/engagements/${IDS.engagementRequested}`).map((call) => call.body)).toEqual([{ action: 'cancel' }]);
    await expect(page.getByText(e.lines.cancelled)).toBeVisible();
  });

  test(`/${locale}/engagements/[id]: a cancel refused with ILLEGAL_TRANSITION reads it again`, async ({ page }) => {
    await openSessionPage(page, locale, engagementPath(IDS.engagementRequested));
    // The page has read the engagement (still requested) before the firm declines it.
    await expect(page.getByRole('button', { name: e.cancel })).toBeVisible();
    backend.engagements.find((item) => item.id === IDS.engagementRequested)!.state = 'declined';
    await page.getByRole('button', { name: e.cancel }).click();
    await page.getByRole('dialog', { name: e.cancelTitle }).getByRole('button', { name: e.cancelConfirm }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(e.problems.changed);
    await expect(page.getByText(e.lines.declined, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: e.cancel })).toHaveCount(0);
  });

  test(`/${locale}/engagements/[id]: confirmed inside the review window offers Write a review; expired offers nothing`, async ({ page }) => {
    await openSessionPage(page, locale, engagementPath(IDS.engagementConfirmed));
    await expect(page.getByText(e.lines.confirmed.replace('{day}', formatDay('2027-01-31T08:00:00Z', locale)))).toBeVisible();
    await expect(page.getByRole('button', { name: t.review.write })).toBeVisible();
    await page.goto(engagementPath(IDS.engagementExpired));
    await expect(page.getByText(e.lines.expired)).toBeVisible();
    await expect(page.getByRole('button', { name: t.review.write })).toHaveCount(0);
    await expect(page.getByRole('button', { name: e.cancel })).toHaveCount(0);
    await page.goto(engagementPath(IDS.missing));
    await expect(page.getByRole('heading', { level: 1, name: e.notAvailable })).toBeVisible();
  });
}
