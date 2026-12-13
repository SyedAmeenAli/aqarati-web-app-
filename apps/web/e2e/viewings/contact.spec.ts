import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import ar from '../../messages/ar.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { expect, test } from '../support/test';
import { USER } from '../session/fake-backend';
import { preparePublicPages } from '../public/directory-helpers';
import { BROKER, FIRM, LISTING, PROVIDER } from '../public/servers';
import { PHONES, ViewingsBackend } from './fake-viewings';

// Contact actions on the public pages (T323), EN + AR, against the fake renderer (server HTML, never a contact) and
// the browser stand-ins (fake-viewings.ts): signed out a tap is a sign-in link and records nothing; signed in it
// records the lead first (one Idempotency-Key per intent, X-Client web) and only then reads the item again with the
// user's token for the number, which stays in the page's memory. Synthetic numbers only.
test.skip(!!process.env.E2E_BASE_URL, 'needs the fake renderer API');

const TEXTS = { en, ar } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const listingPath = (locale: string) => `/${locale}/properties/${LISTING.id}/${LISTING.slug}`;

let backend: ViewingsBackend;

test.beforeEach(async ({ context, baseURL }) => {
  await preparePublicPages(context);
  backend = new ViewingsBackend(new URL(baseURL!).origin);
  await backend.install(context);
  // WhatsApp's site is answered in the browser: nothing leaves the test.
  await context.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>WhatsApp</title>' }));
});

/** Signing in through the fake Firebase can take a few seconds on a busy runner. */
const SIGN_IN_MS = 15_000;

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

/** Signs in from the sign-in page and comes back to a public page; returns once the signed-in actions are there. */
async function signedIn(page: Page, locale: 'en' | 'ar', path: string) {
  const t = TEXTS[locale];
  await page.goto(`/${locale}/sign-in?next=${encodeURIComponent(path)}`);
  // A click before the form is hydrated would be lost.
  await page.waitForLoadState('networkidle');
  await page.getByLabel(t.signIn.email).fill(USER.email);
  await page.getByLabel(t.signIn.password, { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: t.signIn.submit }).click();
  await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: SIGN_IN_MS });
  // The signed-in actions replace the sign-in links once the session is read.
  await expect(page.getByRole('button', { name: t.listing.whatsapp, exact: true })).toBeVisible();
}

const actions = (page: Page) => page.locator('.listing-actions');

for (const locale of ['en', 'ar'] as const) {
  const t = TEXTS[locale];

  test(`/${locale} listing, signed out: Call is a sign-in link back to the listing; no lead is recorded`, async ({ page }) => {
    await page.goto(listingPath(locale));
    const call = actions(page).getByRole('link', { name: t.listing.call, exact: true });
    await expect(call).toHaveAttribute('href', `/${locale}/sign-in?next=${encodeURIComponent(listingPath(locale))}`);
    await call.click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=`));
    expect(backend.callsTo('POST', '/leads')).toHaveLength(0);
    expect(backend.callsTo('GET', `/properties/${LISTING.id}`)).toHaveLength(0);
  });

  test(`/${locale} listing, signed in: WhatsApp records the web lead first, then reads the number and opens wa.me`, async ({ page, context }) => {
    await signedIn(page, locale, listingPath(locale));
    // The page itself, read again while signed in, still carries no contact: it only arrives by the browser call.
    const html = await (await page.request.get(listingPath(locale))).text();
    for (const banned of [PHONES.listing, PHONES.listing.slice(1), 'tel:', 'wa.me', 'Sample Lister']) expect(html, banned).not.toContain(banned);
    await expect(page.getByText(PHONES.listing)).toHaveCount(0);

    const popup = context.waitForEvent('page');
    await actions(page).getByRole('button', { name: t.listing.whatsapp, exact: true }).click();
    const opened = await popup;
    await opened.waitForURL(`https://wa.me/${PHONES.listing.slice(1)}`);
    // The new tab cannot reach back into the page.
    expect(await opened.evaluate(() => window.opener)).toBeNull();
    await opened.close();
    await expect(page.getByRole('status').filter({ hasText: t.contact.whatsappOpened })).toBeVisible();

    const order = backend.calls.filter((call) => call.path === '/leads' || call.path === `/properties/${LISTING.id}`).map((call) => `${call.method} ${call.path}`);
    expect(order).toEqual(['POST /leads', `GET /properties/${LISTING.id}`]);
    const [lead] = backend.callsTo('POST', '/leads');
    expect(lead!.body).toEqual({ property_id: LISTING.id, channel: 'whatsapp' });
    expect(lead!.idempotencyKey).toMatch(UUID);
    expect(lead!.client).toMatch(/^web\//);
    expect(lead!.signedIn).toBe(true);
    expect(backend.callsTo('GET', `/properties/${LISTING.id}`)[0]!.signedIn).toBe(true);
    // Never in the page URL, never stored.
    expect(page.url()).not.toContain(PHONES.listing.slice(1));
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(stored).not.toContain(PHONES.listing.slice(1));
  });

  test(`/${locale} listing, signed in: a double click on WhatsApp records one lead`, async ({ page, context }) => {
    backend.leadDelayMs = 400;
    await signedIn(page, locale, listingPath(locale));
    const popups: string[] = [];
    context.on('page', (opened) => popups.push(opened.url()));
    await actions(page).getByRole('button', { name: t.listing.whatsapp, exact: true }).dblclick();
    await expect(page.getByRole('status').filter({ hasText: t.contact.whatsappOpened })).toBeVisible();
    expect(backend.callsTo('POST', '/leads')).toHaveLength(1);
    expect(backend.callsTo('GET', `/properties/${LISTING.id}`)).toHaveLength(1);
    await expect.poll(() => popups.length).toBe(1);
  });

  test(`/${locale} listing, signed in: a failed lead shows no number and no re-read, with the request id`, async ({ page }) => {
    backend.queue('POST /leads', { status: 500, body: { error: { code: 'INTERNAL', message: 'x', request_id: 'req-lead-500', details: [] } } });
    await signedIn(page, locale, listingPath(locale));
    await actions(page).getByRole('button', { name: t.listing.call, exact: true }).click();
    const alert = actions(page).getByRole('alert');
    await expect(alert).toContainText(t.contact.problems.failed);
    await expect(alert).toContainText('req-lead-500');
    expect(backend.callsTo('GET', `/properties/${LISTING.id}`)).toHaveLength(0);
    await expect(page.getByText(PHONES.listing)).toHaveCount(0);
    expect(await page.content()).not.toContain(PHONES.listing);
  });

  test(`/${locale} listing, signed in on a desktop: Call shows the number with Copy`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signedIn(page, locale, listingPath(locale));
    await actions(page).getByRole('button', { name: t.listing.call, exact: true }).click();
    const panel = actions(page).getByRole('group', { name: t.contact.numberOf.replace('{name}', 'Sample Lister') });
    await expect(panel).toContainText(PHONES.listing);
    // No dialler link on a desktop: the number and Copy.
    await expect(panel.getByRole('link')).toHaveCount(0);
    expect(backend.callsTo('POST', '/leads')[0]!.body).toEqual({ property_id: LISTING.id, channel: 'call' });
    expect(await seriousAxe(page)).toEqual([]);
    await expect(actions(page)).toHaveScreenshot(`contact-call-${locale}.png`);
    await panel.getByRole('button', { name: t.contact.copy }).click();
    await expect(page.getByRole('status').filter({ hasText: t.contact.copied })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(PHONES.listing);
  });

  test.describe('on a touch phone', () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

    test(`/${locale} listing, signed in: Call gives a tel: link to the number`, async ({ page }) => {
      await signedIn(page, locale, listingPath(locale));
      await actions(page).getByRole('button', { name: t.listing.call, exact: true }).click();
      const panel = actions(page).getByRole('group', { name: t.contact.numberOf.replace('{name}', 'Sample Lister') });
      await expect(panel.getByRole('link', { name: t.contact.callNow })).toHaveAttribute('href', `tel:${PHONES.listing}`);
    });
  });

  for (const [name, path, kind, phone, lead] of [
    ['firm', `/${locale}/professionals/${FIRM.id}/${FIRM.slug}`, `/professionals/${FIRM.id}`, PHONES.firm, { professional_id: FIRM.id, channel: 'call' }],
    ['provider', `/${locale}/maintenance/providers/${PROVIDER.id}/${PROVIDER.slug}`, `/maintenance/providers/${PROVIDER.id}`, PHONES.provider, { provider_id: PROVIDER.id, channel: 'call' }],
    ['broker', `/${locale}/brokers/${BROKER.id}/${BROKER.slug}`, `/aqarati-brokers/${BROKER.id}`, PHONES.broker, null],
  ] as const) {
    test(`/${locale} ${name} page, signed in: Call ${lead ? 'records the lead, then' : 'has no lead target and'} reads the number`, async ({ page }) => {
      const response = await page.goto(path);
      const html = await response!.text();
      expect(html).not.toContain(phone);
      await signedIn(page, locale, path);
      await actions(page).getByRole('button', { name: t.listing.call, exact: true }).click();
      await expect(actions(page).getByRole('group')).toContainText(phone);
      expect(backend.callsTo('POST', '/leads').map((call) => call.body)).toEqual(lead ? [lead] : []);
      const reads = backend.callsTo('GET', kind);
      expect(reads).toHaveLength(1);
      expect(reads[0]!.signedIn).toBe(true);
    });
  }
}
