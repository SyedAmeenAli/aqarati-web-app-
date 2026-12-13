import { expect, test } from '../support/test';
import { preparePublicPages } from '../public/directory-helpers';
import { PROVIDER } from '../public/servers';
import { formatCount } from '../../src/lib/format';
import { BookingsBackend, IDS, NOW, OTHER_PROVIDER, OWN_PUBLIC_REVIEW, PUBLIC_REVIEW } from './fake-bookings';
import { openSessionPage, openSignedIn, providerPath, seriousAxe, TEXTS, UUID, type Locale } from './helpers';

// Reviews (T324), EN + AR, against the browser stand-ins: Write a review on a completed booking (stars 1–5 with
// accessible names, a comment of 10 to 500 characters), REVIEW_NOT_ELIGIBLE explained without losing the form, the
// review page with Edit (back to "Visible after review"), My reviews in Activity, and Report on a public review list
// (the app's reasons, once per user per review). Synthetic data only.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

let backend: BookingsBackend;

test.beforeEach(async ({ context, baseURL, page }) => {
  await page.clock.install({ time: NOW });
  await preparePublicPages(context);
  backend = new BookingsBackend(new URL(baseURL!).origin);
  await backend.install(context);
});

const starName = (locale: Locale, value: number) => TEXTS[locale].review.starsOf.replace('{value}', formatCount(value, locale));

for (const locale of ['en', 'ar'] as const) {
  const t = TEXTS[locale];
  const v = t.review;
  const rp = t.reviewReport;

  test(`/${locale}/bookings/[id]: Write a review on a completed booking, then "Visible after review"`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openSessionPage(page, locale, `/${locale}/bookings/${IDS.bookingCompleted}`);
    await page.getByRole('button', { name: v.write }).click();
    const form = page.getByRole('region', { name: v.writeTitle });
    const stars = form.getByRole('radiogroup', { name: v.starsLabel }).getByRole('radio');
    // Five stars, in the order 1 to 5, each with its name in the page language.
    await expect(stars).toHaveCount(5);
    for (let value = 1; value <= 5; value++) await expect(stars.nth(value - 1)).toHaveAccessibleName(starName(locale, value));
    // Right to left in Arabic, left to right in English: the first star sits at the start of the line.
    const first = (await stars.nth(0).locator('xpath=..').boundingBox())!;
    const last = (await stars.nth(4).locator('xpath=..').boundingBox())!;
    expect(locale === 'ar' ? first.x > last.x : first.x < last.x).toBe(true);
    // Too short: Send stays refused and says why.
    await form.getByLabel(v.comment).fill('Too short');
    await form.getByRole('button', { name: v.send }).click();
    await expect(form.getByText(v.ratingNone)).toBeVisible();
    expect(backend.callsTo('POST', '/reviews')).toHaveLength(0);
    await stars.nth(3).check();
    await form.getByLabel(v.comment).fill('Cleaned the pool well and on time.');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(form).toHaveScreenshot(`review-form-${locale}.png`);
    await form.getByRole('button', { name: v.send }).click();
    await expect(page.getByRole('status').filter({ hasText: v.thanks })).toBeVisible();
    await expect(page.getByText(v.visibleAfterReview)).toBeVisible();
    const posts = backend.callsTo('POST', '/reviews');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.idempotencyKey).toMatch(UUID);
    expect(posts[0]!.body).toEqual({ provider_id: OTHER_PROVIDER.id, booking_id: IDS.bookingCompleted, stars: 4, comment: 'Cleaned the pool well and on time.' });
  });

  test(`/${locale}/bookings/[id]: REVIEW_NOT_ELIGIBLE is explained and the form keeps what was written`, async ({ page }) => {
    await openSessionPage(page, locale, `/${locale}/bookings/${IDS.bookingCompleted}`);
    backend.queue('POST /reviews', { status: 422, body: { error: { code: 'REVIEW_NOT_ELIGIBLE', message: 'x', request_id: 'req-3', details: [] } } });
    await page.getByRole('button', { name: v.write }).click();
    const form = page.getByRole('region', { name: v.writeTitle });
    await form.getByRole('radio', { name: starName(locale, 2) }).check();
    await form.getByLabel(v.comment).fill('Came late and left early.');
    await form.getByRole('button', { name: v.send }).click();
    await expect(form.getByRole('alert')).toHaveText(v.problems.notEligible);
    await expect(form.getByRole('radio', { name: starName(locale, 2) })).toBeChecked();
    await expect(form.getByLabel(v.comment)).toHaveValue('Came late and left early.');
  });

  test(`/${locale}/bookings/[id]: a provider already reviewed links to that review instead`, async ({ page }) => {
    await openSessionPage(page, locale, `/${locale}/bookings/${IDS.bookingReviewed}`);
    await expect(page.getByRole('link', { name: v.openYours })).toHaveAttribute('href', `/${locale}/reviews/${IDS.reviewPublished}`);
    await expect(page.getByRole('button', { name: v.write })).toHaveCount(0);
  });

  test(`/${locale}/reviews/[id]: the own review, edited, goes back to "Visible after review"`, async ({ page }) => {
    await openSessionPage(page, locale, `/${locale}/reviews/${IDS.reviewPublished}`);
    await expect(page.getByText(v.states.published, { exact: true })).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`review-page-${locale}.png`, { fullPage: true });
    await page.getByRole('button', { name: v.edit, exact: true }).click();
    const form = page.getByRole('region', { name: v.editTitle });
    await expect(form.getByRole('radio', { name: starName(locale, 4) })).toBeChecked();
    await form.getByRole('radio', { name: starName(locale, 3) }).check();
    await form.getByLabel(v.comment).fill('Fixed the leak, but came an hour late.');
    await form.getByRole('button', { name: v.save }).click();
    await expect(page.getByRole('status').filter({ hasText: v.saved })).toBeVisible();
    expect(backend.callsTo('PATCH', `/reviews/${IDS.reviewPublished}`).map((call) => call.body)).toEqual([{ version: 2, stars: 3, comment: 'Fixed the leak, but came an hour late.' }]);
    await expect(page.getByText(v.states.pending_moderation, { exact: true })).toBeVisible();
    await expect(page.getByText(v.visibleAfterReview)).toBeVisible();
  });

  test(`/${locale}/reviews/[id]: a removed review shows why and cannot be edited; another id is not available`, async ({ page }) => {
    await openSessionPage(page, locale, `/${locale}/reviews/${IDS.reviewRemoved}`);
    await expect(page.getByText(v.removedReason)).toBeVisible();
    await expect(page.getByRole('button', { name: v.edit, exact: true })).toHaveCount(0);
    await page.goto(`/${locale}/reviews/${IDS.missing}`);
    await expect(page.getByRole('heading', { level: 1, name: v.notAvailable })).toBeVisible();
  });

  test(`/${locale}/activity?tab=reviews: My reviews with their state, "Visible after review" and Edit`, async ({ page }) => {
    await openSessionPage(page, locale, `/${locale}/activity?tab=reviews`);
    const pending = page.getByRole('listitem').filter({ hasText: 'Al Noor Developers' });
    await expect(pending.getByText(t.activity.visibleAfterReview)).toBeVisible();
    const edit = pending.getByRole('link', { name: t.activity.editReviewFor.replace('{name}', 'Al Noor Developers') });
    await expect(edit).toHaveAttribute('href', `/${locale}/reviews/${IDS.reviewPending}?edit=1`);
    const removed = page.getByRole('listitem').filter({ hasText: 'Cool Air Services' });
    await expect(removed.getByRole('link', { name: t.activity.editReview })).toHaveCount(0);
    await edit.click();
    await expect(page.getByRole('region', { name: v.editTitle })).toBeVisible();
  });

  test(`/${locale} provider page: Report with a reason, once; the own review has no Report`, async ({ page }) => {
    await openSignedIn(page, locale, providerPath(locale));
    const reviews = page.getByRole('region', { name: t.professionals.reviews });
    const own = reviews.getByRole('listitem').filter({ hasText: OWN_PUBLIC_REVIEW.name });
    await expect(own.getByText(rp.yours)).toBeVisible();
    await expect(own.getByRole('button', { name: rp.reportFor.replace('{name}', OWN_PUBLIC_REVIEW.name) })).toHaveCount(0);
    await reviews.getByRole('button', { name: rp.reportFor.replace('{name}', PUBLIC_REVIEW.name) }).click();
    const dialog = page.getByRole('dialog', { name: rp.title });
    await expect(dialog.getByRole('radio')).toHaveCount(5);
    await dialog.getByRole('button', { name: rp.send }).click();
    await expect(dialog.getByText(rp.needReason)).toBeVisible();
    await dialog.getByRole('radio', { name: rp.reasons.false }).check();
    await dialog.getByLabel(rp.note).fill('The dates in this review are wrong.');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(dialog).toHaveScreenshot(`report-dialog-${locale}.png`);
    await dialog.getByRole('button', { name: rp.send }).click();
    await expect(dialog.getByText(rp.doneTitle)).toBeVisible();
    const posts = backend.callsTo('POST', `/reviews/${PUBLIC_REVIEW.id}/reports`);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.idempotencyKey).toMatch(UUID);
    expect(posts[0]!.body).toEqual({ reason: 'false', note: 'The dates in this review are wrong.' });
    await dialog.getByRole('button', { name: rp.close }).click();
    // Reported: no second report from this page.
    const row = reviews.getByRole('listitem').filter({ hasText: PUBLIC_REVIEW.name });
    await expect(row.getByText(rp.reported)).toBeVisible();
    await expect(row.getByRole('button', { name: rp.reportFor.replace('{name}', PUBLIC_REVIEW.name) })).toHaveCount(0);
  });

  test(`/${locale} provider page: a review reported before says so (409 CONFLICT)`, async ({ page }) => {
    backend.reported.add(PUBLIC_REVIEW.id);
    await openSignedIn(page, locale, providerPath(locale));
    const reviews = page.getByRole('region', { name: t.professionals.reviews });
    await reviews.getByRole('button', { name: rp.reportFor.replace('{name}', PUBLIC_REVIEW.name) }).click();
    const dialog = page.getByRole('dialog', { name: rp.title });
    await dialog.getByRole('radio', { name: rp.reasons.spam }).check();
    await dialog.getByRole('button', { name: rp.send }).click();
    await expect(dialog.getByText(rp.already)).toBeVisible();
  });

  test(`/${locale} provider page signed out: Report is a sign-in link`, async ({ page }) => {
    await page.goto(providerPath(locale));
    const link = page.getByRole('link', { name: t.professionals.reportReview.replace('{name}', PUBLIC_REVIEW.name) });
    await expect(link).toHaveAttribute('href', `/${locale}/sign-in?next=${encodeURIComponent(providerPath(locale))}`);
    expect(PROVIDER.id).toMatch(UUID);
  });
}
