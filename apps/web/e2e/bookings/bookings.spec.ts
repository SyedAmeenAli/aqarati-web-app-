import { expect, test } from '../support/test';
import { preparePublicPages } from '../public/directory-helpers';
import { PROVIDER } from '../public/servers';
import { BookingsBackend, IDS, NOW } from './fake-bookings';
import { openSessionPage, openSignedIn, providerPath, seriousAxe, TEXTS, UUID } from './helpers';

// Book a provider on its page and the booking page `/<l>/bookings/[id]` (T324), EN + AR, against the browser
// stand-ins (fake-bookings.ts): the form of the app (service, a day from tomorrow in Muscat, the window, notes), one
// booking for a double click, the status timeline, the requester's cancel, ILLEGAL_TRANSITION reading the booking
// again and the system's cancellation when the provider was suspended. Synthetic data only.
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
  const f = t.providerBooking;
  const b = t.bookingPage;
  const bookingPath = (id: string) => `/${locale}/bookings/${id}`;

  test(`/${locale} provider page signed out: Book is a sign-in link and nothing is sent`, async ({ page }) => {
    await page.goto(providerPath(locale));
    const book = page.getByRole('link', { name: t.maintenance.book, exact: true });
    await expect(book).toHaveAttribute('href', `/${locale}/sign-in?next=${encodeURIComponent(providerPath(locale))}`);
    expect(backend.callsTo('POST', '/maintenance/bookings')).toHaveLength(0);
  });

  test(`/${locale} provider page: the booking form, a double click sends one booking, then the booking page`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openSignedIn(page, locale, providerPath(locale));
    const open = page.getByRole('button', { name: t.maintenance.book, exact: true });
    await open.click();
    await expect(open).toHaveAttribute('aria-expanded', 'true');
    const form = page.getByRole('region', { name: f.title });
    // The provider's own services only.
    const services = form.getByRole('group', { name: f.service }).getByRole('radio');
    await expect(services).toHaveCount(2);
    // A day from tomorrow in Muscat.
    const day = form.getByLabel(f.date);
    await expect(day).toHaveAttribute('min', '2026-12-06');
    await expect(day).toHaveAttribute('max', '2027-03-05');
    // Nothing chosen: the form says what is missing and sends nothing.
    await form.getByRole('button', { name: f.send }).click();
    await expect(form.getByText(f.needDate)).toBeVisible();
    await expect(form.getByText(f.needWindow)).toBeVisible();
    expect(backend.callsTo('POST', '/maintenance/bookings')).toHaveLength(0);

    await services.nth(1).check();
    await day.fill('2026-12-08');
    await form.getByRole('group', { name: f.window }).getByRole('radio', { name: f.windows.afternoon }).check();
    await form.getByLabel(f.notes).fill('  Two AC units to service.  ');
    await expect(form.getByText(f.notesCount.replace('{count}', locale === 'ar' ? '٢٨' : '28').replace('{max}', locale === 'ar' ? '٥٠٠' : '500'))).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(form).toHaveScreenshot(`provider-booking-${locale}.png`);

    backend.postDelayMs = 600;
    await form.getByRole('button', { name: f.send }).dblclick();
    await expect(page).toHaveURL(new RegExp(`/${locale}/bookings/[0-9a-f-]{36}$`));
    const posts = backend.callsTo('POST', '/maintenance/bookings');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.idempotencyKey).toMatch(UUID);
    expect(posts[0]!.body).toEqual({ provider_id: PROVIDER.id, category: 'ac', date: '2026-12-08', preferred_window: 'afternoon', notes: 'Two AC units to service.' });
    await expect(page.getByRole('heading', { level: 1, name: PROVIDER.name })).toBeVisible();
    await expect(page.getByText(b.outcome.requested)).toBeVisible();
  });

  test(`/${locale} provider page: a day that already started in Muscat says so, and the next send is a new intent`, async ({ page }) => {
    await openSignedIn(page, locale, providerPath(locale));
    await page.getByRole('button', { name: t.maintenance.book, exact: true }).click();
    const form = page.getByRole('region', { name: f.title });
    backend.queue('POST /maintenance/bookings', { status: 400, body: { error: { code: 'VALIDATION_FAILED', message: 'x', request_id: 'req-1', details: [{ field: 'date', code: 'NOT_IN_FUTURE' }] } } });
    await form.getByRole('group', { name: f.service }).getByRole('radio').first().check();
    await form.getByLabel(f.date).fill('2026-12-06');
    await form.getByRole('group', { name: f.window }).getByRole('radio', { name: f.windows.morning }).check();
    await form.getByRole('button', { name: f.send }).click();
    await expect(form.getByRole('alert')).toHaveText(f.problems.notInFuture);
    await expect(form.getByLabel(f.date)).toHaveValue('');
    await form.getByLabel(f.date).fill('2026-12-07');
    await form.getByRole('button', { name: f.send }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/bookings/[0-9a-f-]{36}$`));
    const keys = backend.callsTo('POST', '/maintenance/bookings').map((call) => call.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[0]).not.toBe(keys[1]);
  });

  test(`/${locale}/bookings/[id]: the notification link lands on the page; the timeline; the requester cancels`, async ({ page }) => {
    await openSessionPage(page, locale, bookingPath(IDS.bookingConfirmed));
    const timeline = page.getByRole('list', { name: b.timeline });
    await expect(timeline.getByRole('listitem')).toHaveText([new RegExp(b.steps.requested), new RegExp(b.steps.confirmed), new RegExp(b.steps.completed)]);
    await expect(timeline.locator('[aria-current="step"]')).toContainText(b.steps.confirmed);
    await expect(page.getByText(b.outcome.confirmed)).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`booking-confirmed-${locale}.png`, { fullPage: true });

    await page.getByRole('button', { name: b.cancel }).click();
    const dialog = page.getByRole('dialog', { name: b.cancelTitle });
    // The modal sits in the middle of the window, not in a corner.
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    const width = await page.evaluate(() => document.documentElement.clientWidth);
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
    expect(box.y).toBeGreaterThan(0);
    await dialog.getByRole('button', { name: b.cancelConfirm }).click();
    await expect(page.getByRole('status').filter({ hasText: b.cancelled })).toBeVisible();
    expect(backend.callsTo('PATCH', `/maintenance/bookings/${IDS.bookingConfirmed}`).map((call) => call.body)).toEqual([{ action: 'cancel' }]);
    await expect(page.getByText(b.outcome.cancelledByYou)).toBeVisible();
    await expect(page.getByRole('button', { name: b.cancel })).toHaveCount(0);
  });

  test(`/${locale}/bookings/[id]: a cancel refused with ILLEGAL_TRANSITION reads the booking again`, async ({ page }) => {
    await openSessionPage(page, locale, bookingPath(IDS.bookingRequested));
    // The page has read the booking (still requested) before the provider declines it.
    await expect(page.getByRole('button', { name: b.cancel })).toBeVisible();
    const reads = backend.callsTo('GET', '/me/bookings').length;
    // The provider declined meanwhile.
    backend.bookings.find((item) => item.id === IDS.bookingRequested)!.state = 'declined';
    await page.getByRole('button', { name: b.cancel }).click();
    await page.getByRole('dialog', { name: b.cancelTitle }).getByRole('button', { name: b.cancelConfirm }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(b.problems.changed);
    await expect(page.getByText(b.outcome.declined)).toBeVisible();
    expect(backend.callsTo('GET', '/me/bookings').length).toBeGreaterThan(reads);
    await expect(page.getByRole('button', { name: b.cancel })).toHaveCount(0);
  });

  test(`/${locale}/bookings/[id]: a booking the system cancelled (provider suspended) says why`, async ({ page }) => {
    await openSessionPage(page, locale, bookingPath(IDS.bookingSystem));
    await expect(page.getByText(b.outcome.cancelledBySystem)).toBeVisible();
    await expect(page.getByText(b.outcome.cancelledBySystemBody)).toBeVisible();
    await expect(page.getByRole('list', { name: b.timeline }).locator('[aria-current="step"]')).toContainText(b.steps.cancelled);
    await expect(page.getByRole('button', { name: b.cancel })).toHaveCount(0);
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`booking-system-cancelled-${locale}.png`, { fullPage: true });
  });

  test(`/${locale}/bookings/[id]: the provider side reads it without actions; another account's is not available`, async ({ page }) => {
    await openSessionPage(page, locale, bookingPath(IDS.bookingProvider));
    await expect(page.getByText(b.providerSide)).toBeVisible();
    await expect(page.getByRole('button', { name: b.cancel })).toHaveCount(0);
    // The requester's notes are shown to the provider too (as the app), under their own heading.
    await expect(page.getByRole('heading', { level: 2, name: b.requesterNotes })).toBeVisible();
    await expect(page.getByText('Kitchen sink is leaking.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: b.notes })).toHaveCount(0);
    // Found under as=provider after as=requester.
    expect(backend.callsTo('GET', '/me/bookings').map((call) => new URLSearchParams(call.query).get('as'))).toEqual(['requester', 'provider']);
    await page.goto(bookingPath(IDS.missing));
    await expect(page.getByRole('heading', { level: 1, name: b.notAvailable })).toBeVisible();
    await page.goto(`/${locale}/bookings/not-a-uuid`);
    await expect(page.getByRole('heading', { level: 1, name: t.notFound.title })).toBeVisible();
  });
}
