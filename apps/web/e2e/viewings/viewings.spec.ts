import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import ar from '../../messages/ar.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { formatDayLabel, formatTime } from '../../src/lib/muscat-time';
import { expect, test } from '../support/test';
import { USER } from '../session/fake-backend';
import { preparePublicPages } from '../public/directory-helpers';
import { LISTING } from '../public/servers';
import { IDS, PHONES, ViewingsBackend } from './fake-viewings';

// Book a viewing on the listing page and the viewing page `/<l>/viewings/[id]` (T323), EN + AR, against the
// browser stand-ins (fake-viewings.ts): the week grid (7 columns from 600 px, a day list below) in Muscat time with
// the zone shown, a request with one Idempotency-Key, SLOT_TAKEN reading the week again; the viewing's actions per
// side with the version, ILLEGAL_TRANSITION and VERSION_MISMATCH reading the viewing again. Synthetic data only.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

const TEXTS = { en, ar } as const;
type Locale = keyof typeof TEXTS;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const listingPath = (locale: string) => `/${locale}/properties/${LISTING.id}/${LISTING.slug}`;
/** Sunday 6 December 2026, 10:00 in Muscat: this week runs from 6 to 12 December. */
const CLOCK = new Date('2026-12-06T06:00:00Z');

let backend: ViewingsBackend;

test.beforeEach(async ({ context, baseURL, page }) => {
  await page.clock.install({ time: CLOCK });
  await preparePublicPages(context);
  backend = new ViewingsBackend(new URL(baseURL!).origin);
  await backend.install(context);
});

/** Signing in through the fake Firebase can take a few seconds on a busy runner. */
const SIGN_IN_MS = 15_000;

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

async function signIn(page: Page, locale: Locale) {
  const t = TEXTS[locale].signIn;
  // A click before the form is hydrated would be lost.
  await page.waitForLoadState('networkidle');
  await page.getByLabel(t.email).fill(USER.email);
  await page.getByLabel(t.password, { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: t.submit }).click();
}

/** The listing page, signed in, with the booking calendar open. */
async function openBooking(page: Page, locale: Locale) {
  const t = TEXTS[locale];
  await page.goto(`/${locale}/sign-in?next=${encodeURIComponent(listingPath(locale))}`);
  await signIn(page, locale);
  await expect(page).toHaveURL(new RegExp(`${listingPath(locale)}$`), { timeout: SIGN_IN_MS });
  const open = page.getByRole('button', { name: t.listing.book });
  await open.click();
  await expect(open).toHaveAttribute('aria-expanded', 'true');
  const region = page.getByRole('region', { name: t.booking.title });
  await expect(region.getByRole('button', { name: slotName(locale, '2026-12-07T05:00:00Z') })).toBeVisible();
  return region;
}

/** The accessible name of a time: its Muscat day and time. */
const slotName = (locale: Locale, startsAt: string) =>
  TEXTS[locale].booking.slot.replace('{day}', formatDayLabel(startsAt.slice(0, 10), locale)).replace('{time}', formatTime(startsAt, locale));

/** A session page: the guard sends the visitor to sign in, then back. */
async function openViewing(page: Page, locale: Locale, id: string) {
  const response = await page.goto(`/${locale}/viewings/${id}`);
  expect(response?.status()).toBe(200);
  expect(response!.headers()['cache-control']).toMatch(/private.*no-store|no-store.*private/);
  await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=`));
  await signIn(page, locale);
  await expect(page).toHaveURL(new RegExp(`/${locale}/viewings/${id}$`), { timeout: SIGN_IN_MS });
}

const PATCH = (id: string) => `/viewings/${id}`;

for (const locale of ['en', 'ar'] as const) {
  const t = TEXTS[locale];
  const b = t.booking;
  const v = t.viewing;

  test(`/${locale} listing: the week grid in Muscat time with the zone, then a request with one key`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const region = await openBooking(page, locale);
    await expect(region.getByText(b.zone)).toBeVisible();
    const [first] = backend.callsTo('GET', `/properties/${LISTING.id}/availability`);
    const query = new URLSearchParams(first!.query);
    expect([query.get('from'), query.get('to')]).toEqual(['2026-12-05T20:00:00.000Z', '2026-12-12T20:00:00.000Z']);
    // Seven columns from 600 px.
    const columns = await region.locator('.week-calendar__days').evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(7);
    // 23:30 on Saturday in Muscat stays on Saturday 12 December.
    await expect(region.getByRole('button', { name: slotName(locale, '2026-12-12T19:30:00Z') })).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(region).toHaveScreenshot(`booking-1280-${locale}.png`);

    await region.getByRole('button', { name: slotName(locale, '2026-12-07T05:00:00Z') }).click();
    await region.getByRole('button', { name: b.request }).click();
    const requested = b.requested.replace('{day}', formatDayLabel('2026-12-07', locale)).replace('{time}', formatTime('2026-12-07T05:00:00Z', locale));
    await expect(region.getByRole('status').filter({ hasText: requested })).toBeVisible();
    const posts = backend.callsTo('POST', `/properties/${LISTING.id}/viewings`);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.body).toEqual({ slot_id: IDS.slotMon9 });
    expect(posts[0]!.idempotencyKey).toMatch(UUID);
    const created = backend.viewings.at(-1)!;
    await expect(region.getByRole('link', { name: b.seeViewing })).toHaveAttribute('href', `/${locale}/viewings/${created.id}`);
  });

  test(`/${locale} listing at 375 px: the days as a list, no horizontal scroll`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const region = await openBooking(page, locale);
    const columns = await region.locator('.week-calendar__days').evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await seriousAxe(page)).toEqual([]);
    // Tall enough for the whole week, so the fixed bottom bar does not cover a day in the picture.
    await page.setViewportSize({ width: 375, height: 1600 });
    await expect(region).toHaveScreenshot(`booking-375-${locale}.png`);
  });

  test(`/${locale} listing: a time taken meanwhile says so and reads the week again`, async ({ page }) => {
    const region = await openBooking(page, locale);
    const taken = region.getByRole('button', { name: slotName(locale, '2026-12-07T06:00:00Z') });
    await taken.click();
    // Someone else books it between the read and the request.
    backend.slots.find((slot) => slot.slot_id === IDS.slotMon10)!.booked = true;
    await region.getByRole('button', { name: b.request }).click();
    await expect(region.getByRole('alert')).toHaveText(b.problems.slotTaken);
    await expect.poll(() => backend.callsTo('GET', `/properties/${LISTING.id}/availability`).length).toBe(2);
    await expect(taken).toHaveCount(0);
    // The next try is a new intent: a new key.
    await region.getByRole('button', { name: slotName(locale, '2026-12-09T14:30:00Z') }).click();
    await region.getByRole('button', { name: b.request }).click();
    await expect(region.getByRole('link', { name: b.seeViewing })).toBeVisible();
    const keys = backend.callsTo('POST', `/properties/${LISTING.id}/viewings`).map((call) => call.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys[0]).not.toBe(keys[1]);
  });

  test.describe('a viewer in another time zone', () => {
    test.use({ timezoneId: 'America/Los_Angeles' });

    test(`/${locale} listing: times stay in Muscat time, labelled`, async ({ page }) => {
      const region = await openBooking(page, locale);
      await expect(region.getByText(b.zone)).toBeVisible();
      // 9:00 on Monday in Muscat is 21:00 on Sunday in Los Angeles: the grid shows Monday, 9:00 AM.
      const monday = region.getByRole('listitem').filter({ has: page.getByRole('heading', { name: formatDayLabel('2026-12-07', locale) }) });
      await expect(monday.getByRole('button', { name: slotName(locale, '2026-12-07T05:00:00Z') })).toBeVisible();
      await expect(monday).toContainText(formatTime('2026-12-07T05:00:00Z', locale));
      // Next week, from the calendar's own navigation.
      await region.getByRole('button', { name: t.calendar.nextWeek }).click();
      await expect(region.getByRole('button', { name: slotName(locale, '2026-12-14T05:00:00Z') })).toBeVisible();
    });
  });

  test(`/${locale}/viewings/[id]: the notification link lands on the page; the host confirms with the version`, async ({ page }) => {
    await openViewing(page, locale, IDS.viewing);
    await expect(page.getByRole('heading', { level: 1, name: v.title })).toBeVisible();
    await expect(page.getByText(v.states.requested, { exact: true })).toBeVisible();
    await expect(page.getByText(v.zone, { exact: true })).toBeVisible();
    await expect(page.getByText('Sample Buyer')).toBeVisible();
    const buttons = page.getByRole('region', { name: v.actionsTitle }).getByRole('button');
    await expect(buttons).toHaveText([v.actions.confirm, v.actions.decline, v.actions.cancel]);
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`viewing-host-${locale}.png`, { fullPage: true });

    await page.getByRole('button', { name: v.actions.confirm }).click();
    await expect(page.getByRole('status').filter({ hasText: v.done.confirm })).toBeVisible();
    expect(backend.callsTo('PATCH', PATCH(IDS.viewing)).map((call) => call.body)).toEqual([{ action: 'confirm', version: 2 }]);
    await expect(page.getByText(v.states.confirmed, { exact: true })).toBeVisible();
    // Once confirmed, the buyer's phone (decision D81).
    await expect(page.getByRole('link', { name: v.call })).toHaveAttribute('href', `tel:${PHONES.buyer}`);
  });

  test(`/${locale}/viewings/[id]: a host acting on a viewing cancelled meanwhile gets ILLEGAL_TRANSITION and the new state`, async ({ page }) => {
    await openViewing(page, locale, IDS.viewing);
    await expect(page.getByRole('button', { name: v.actions.confirm })).toBeVisible();
    // The buyer cancelled while the host's page was open.
    Object.assign(backend.find(IDS.viewing), { state: 'cancelled', cancelled_by: 'requester', cancel_reason: 'changed_plans' });
    await page.getByRole('button', { name: v.actions.confirm }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(v.problems.changed);
    await expect.poll(() => backend.callsTo('GET', `/viewings/${IDS.viewing}`).length).toBe(2);
    await expect(page.getByText(v.states.cancelled, { exact: true })).toBeVisible();
    await expect(page.getByText(v.outcome.requester)).toBeVisible();
    await expect(page.getByRole('region', { name: v.actionsTitle }).getByRole('button')).toHaveCount(0);
  });

  test(`/${locale}/viewings/[id]: VERSION_MISMATCH reads the viewing again; the next try sends the new version`, async ({ page }) => {
    await openViewing(page, locale, IDS.viewing);
    await expect(page.getByRole('button', { name: v.actions.confirm })).toBeVisible();
    backend.find(IDS.viewing).version = 5;
    await page.getByRole('button', { name: v.actions.confirm }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(v.problems.changed);
    await expect.poll(() => backend.callsTo('GET', `/viewings/${IDS.viewing}`).length).toBe(2);
    await page.getByRole('button', { name: v.actions.confirm }).click();
    await expect(page.getByRole('status').filter({ hasText: v.done.confirm })).toBeVisible();
    expect(backend.callsTo('PATCH', PATCH(IDS.viewing)).map((call) => (call.body as { version: number }).version)).toEqual([2, 5]);
  });

  test(`/${locale}/viewings/[id]: the host declines with a reason`, async ({ page }) => {
    await openViewing(page, locale, IDS.viewing);
    await page.getByRole('button', { name: v.actions.decline }).click();
    const dialog = page.getByRole('dialog', { name: v.declineTitle });
    await dialog.getByLabel(v.reason).selectOption('schedule_conflict');
    await dialog.getByRole('button', { name: v.actions.decline }).click();
    await expect(page.getByRole('status').filter({ hasText: v.done.decline })).toBeVisible();
    expect(backend.callsTo('PATCH', PATCH(IDS.viewing)).map((call) => call.body)).toEqual([{ action: 'decline', version: 2, reason: 'schedule_conflict' }]);
    await expect(page.getByText(v.outcome.declined)).toBeVisible();
  });

  test(`/${locale}/viewings/[id]: the host reschedules a confirmed viewing to a free time`, async ({ page }) => {
    await openViewing(page, locale, IDS.viewingConfirmed);
    await expect(page.getByRole('link', { name: v.call })).toHaveAttribute('href', `tel:${PHONES.buyer}`);
    await expect(page.getByRole('region', { name: v.actionsTitle }).getByRole('button')).toHaveText([v.actions.reschedule, v.actions.cancel]);
    await page.getByRole('button', { name: v.actions.reschedule }).click();
    const dialog = page.getByRole('dialog', { name: v.rescheduleTitle });
    await dialog.getByRole('button', { name: slotName(locale, '2026-12-09T14:30:00Z') }).click();
    await dialog.getByRole('button', { name: v.rescheduleConfirm }).click();
    await expect(page.getByRole('status').filter({ hasText: v.done.reschedule })).toBeVisible();
    expect(backend.callsTo('PATCH', PATCH(IDS.viewingConfirmed)).map((call) => call.body)).toEqual([{ action: 'reschedule', version: 2, slot_id: IDS.slotWed }]);
    await expect(page.getByText(formatTime('2026-12-09T14:30:00Z', locale)).first()).toBeVisible();
  });

  test(`/${locale}/viewings/[id]: the host marks an ended viewing completed`, async ({ page }) => {
    await openViewing(page, locale, IDS.viewingEnded);
    await expect(page.getByRole('region', { name: v.actionsTitle }).getByRole('button')).toHaveText([v.actions.complete, v.actions.reschedule, v.actions.cancel]);
    await page.getByRole('button', { name: v.actions.complete }).click();
    await expect(page.getByRole('status').filter({ hasText: v.done.complete })).toBeVisible();
    await expect(page.getByText(v.states.completed, { exact: true })).toBeVisible();
  });

  test(`/${locale}/viewings/[id]: the requester can only cancel, with a reason`, async ({ page }) => {
    await openViewing(page, locale, IDS.viewingMine);
    const buttons = page.getByRole('region', { name: v.actionsTitle }).getByRole('button');
    await expect(buttons).toHaveText([v.actions.cancel]);
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`viewing-requester-${locale}.png`, { fullPage: true });
    await buttons.click();
    const dialog = page.getByRole('dialog', { name: v.cancelTitle });
    await dialog.getByLabel(v.reason).selectOption('changed_plans');
    await dialog.getByRole('button', { name: v.actions.cancel }).click();
    await expect(page.getByRole('status').filter({ hasText: v.done.cancel })).toBeVisible();
    expect(backend.callsTo('PATCH', PATCH(IDS.viewingMine)).map((call) => call.body)).toEqual([{ action: 'cancel', version: 2, reason: 'changed_plans' }]);
  });

  test(`/${locale}/viewings/[id]: a viewing of another account is not available; a malformed id never reaches the API`, async ({ page }) => {
    await openViewing(page, locale, IDS.missing);
    await expect(page.getByRole('heading', { level: 1, name: v.notAvailable })).toBeVisible();
    await page.goto(`/${locale}/viewings/not-a-uuid`);
    await expect(page.getByRole('heading', { level: 1, name: t.notFound.title })).toBeVisible();
    expect(backend.callsTo('GET', /not-a-uuid/)).toHaveLength(0);
  });
}
