import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, test } from '../support/test';
import type { Messages as Texts } from '../../src/lib/messages';
import { USER } from '../session/fake-backend';
import { BIZ, BusinessBackend, type Persona } from './fake-business';

// The business pages of the workspace (W6 part 3) against the stand-ins for Firebase and the API (fake-business.ts),
// in English and Arabic, with axe and screenshots: the company profile (live edits, change sets, logo), a developer's
// projects (create, edit, draft), the company's engagements and a provider's bookings with their actions, and the
// error answers. Synthetic data only. The page text is read from the message files, so both languages are checked.

const MESSAGES = { en: JSON.parse(readFileSync('messages/en.json', 'utf8')) as Texts, ar: JSON.parse(readFileSync('messages/ar.json', 'utf8')) as Texts };
const SIGN_IN = {
  en: { email: 'Email', password: 'Password', signIn: 'Sign in' },
  ar: { email: 'البريد الإلكتروني', password: 'كلمة المرور', signIn: 'تسجيل الدخول' },
};
type Locale = keyof typeof MESSAGES;

/** A 1×1 PNG, made here: a synthetic logo. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

let backend: BusinessBackend;

async function start(page: Page, baseURL: string, persona: Persona) {
  backend = new BusinessBackend(new URL(baseURL).origin, persona);
  await backend.install(page.context());
  // Staging has a browser Maps key, the local server none: the Maps script is refused here, so the pin map leaves the
  // page as when it fails to load, and the page is the same on both (no live map tiles in the screenshots).
  await page.context().route(/^https:\/\/maps\.googleapis\.com\//, (route) => route.abort());
}

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

/** The values of this browser's draft of one form (IndexedDB aqarati-drafts), or null while none is saved. */
function draftOf(page: Page, formId: string) {
  return page.evaluate(
    (suffix) =>
      new Promise<Record<string, unknown> | null>((resolve, reject) => {
        const open = indexedDB.open('aqarati-drafts');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('drafts')) {
            db.close();
            return resolve(null);
          }
          const all = db.transaction('drafts').objectStore('drafts').getAll();
          all.onsuccess = () => {
            db.close();
            const found = (all.result as { key: string; values: Record<string, unknown> }[]).find((record) => record.key.endsWith(`:${suffix}`));
            resolve(found?.values ?? null);
          };
          all.onerror = () => reject(all.error);
        };
      }),
    formId,
  );
}

/** Opens a page behind the guards: sign-in first, then back. These pages are never stored. */
async function open(page: Page, locale: Locale, path: string, landing = path) {
  const t = SIGN_IN[locale];
  const response = await page.goto(`/${locale}${path}`);
  expect(response!.headers()['cache-control']).toMatch(/private.*no-store|no-store.*private/);
  await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=`));
  await page.getByLabel(t.email).fill(USER.email);
  await page.getByLabel(t.password, { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: t.signIn }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}${landing.replace(/[?]/g, '\\?')}$`));
}

for (const locale of ['en', 'ar'] as const) {
  const w = MESSAGES[locale].workspace;
  const p = w.profile;

  test(`/${locale}/workspace/profile: bio live at once, address as a change set keeping the live value, logo with preview`, async ({ page, baseURL }) => {
    await start(page, baseURL!, 'development');
    await open(page, locale, '/workspace', '/workspace/projects');
    const nav = page.getByRole('navigation', { name: w.navLabel });
    await expect(nav.getByRole('link')).toHaveText([w.nav.projects, w.nav.engagements, w.nav.profile]);
    await nav.getByRole('link', { name: w.nav.profile }).click();
    await expect(page.getByRole('heading', { level: 1, name: p.title })).toBeVisible();
    const live = page.getByRole('region', { name: p.liveTitle });
    await expect(live).toContainText('Way 2701, Building 12');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page.getByRole('region', { name: p.pin.mapLabel })).toHaveCount(0);
    await expect(page).toHaveScreenshot(`profile-${locale}.png`, { fullPage: true });

    // Bio: live at once (200).
    const about = page.getByRole('region', { name: p.aboutTitle });
    await about.getByLabel(p.fields.bio).fill('Homes in Muscat and Seeb since 2010.');
    await about.getByRole('button', { name: p.saveAbout }).click();
    await expect(page.getByText(p.saved)).toBeVisible();
    expect(backend.callsTo('PATCH', `/organizations/${BIZ.org}`).at(-1)!.body).toEqual({ version: 4, bio: 'Homes in Muscat and Seeb since 2010.' });
    await expect(live).toContainText('Homes in Muscat and Seeb since 2010.');

    // Address: a change set (202); customers keep seeing the old address.
    const details = page.getByRole('region', { name: p.detailsTitle });
    await details.getByLabel(p.place.line).fill('Way 3001, Building 7');
    await details.getByRole('button', { name: p.sendForReview }).click();
    await expect(details.getByText(p.inReview)).toBeVisible();
    expect(backend.callsTo('PATCH', `/organizations/${BIZ.org}`).at(-1)!.body).toEqual({
      version: 5,
      address: { address_line: 'Way 3001, Building 7', wilayat_id: BIZ.bawshar, area_id: null },
    });
    await expect(live).toContainText('Way 2701, Building 12');
    await expect(page.getByText(p.pendingFields.replace('{fields}', p.fields.address))).toBeVisible();

    // Logo: preview, then a multipart POST with an Idempotency-Key. The first gets no answer: sending again is the
    // same upload with the same key; it then waits for review.
    const logo = page.getByRole('region', { name: p.logoTitle });
    await logo.getByLabel(p.logoPick).setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
    await expect(logo.getByRole('img', { name: p.logoPreview })).toBeVisible();
    backend.queue('POST /organizations/{id}/logo', { status: 0, body: undefined });
    await logo.getByRole('button', { name: p.logoSend }).click();
    await expect(logo.getByRole('alert')).toHaveText(p.problems.network);
    await logo.getByRole('button', { name: p.logoSend }).click();
    await expect(logo.getByText(p.inReview)).toBeVisible();
    const upload = backend.callsTo('POST', `/organizations/${BIZ.org}/logo`);
    expect(upload).toHaveLength(2);
    expect(upload[0]!.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(upload[1]!.idempotencyKey).toBe(upload[0]!.idempotencyKey);
    expect(upload[1]!.contentType).toMatch(/^multipart\/form-data/);
  });

  test(`/${locale}/workspace/profile: another device saved first (VERSION_MISMATCH): the new values show and what was typed is kept`, async ({ page, baseURL }) => {
    await start(page, baseURL!, 'development');
    await open(page, locale, '/workspace/profile');
    const about = page.getByRole('region', { name: p.aboutTitle });
    await expect(about.getByLabel(p.fields.bio)).toHaveValue('Homes in Muscat since 2010.');
    // Meanwhile the bio is changed on another device: the version read by this page is now stale.
    Object.assign(backend.org, { bio: 'Changed on another device.', version: 5 });
    await about.getByLabel(p.fields.about_us).fill('Sample about us, typed here.');
    await about.getByRole('button', { name: p.saveAbout }).click();
    await expect(about.getByRole('alert')).toHaveText(p.problems.stale);
    expect(backend.callsTo('PATCH', `/organizations/${BIZ.org}`).at(-1)!.body).toEqual({ version: 4, about_us: 'Sample about us, typed here.' });
    // Read again: the live values and the untouched field show the other device's bio; the typed text stays.
    await expect(page.getByRole('region', { name: p.liveTitle })).toContainText('Changed on another device.');
    await expect(about.getByLabel(p.fields.bio)).toHaveValue('Changed on another device.');
    await expect(about.getByLabel(p.fields.about_us)).toHaveValue('Sample about us, typed here.');
    expect(await seriousAxe(page)).toEqual([]);
    // Saving again sends only the owner's change, with the new version, and keeps the other device's bio.
    await about.getByRole('button', { name: p.saveAbout }).click();
    await expect(about.getByText(p.saved)).toBeVisible();
    expect(backend.callsTo('PATCH', `/organizations/${BIZ.org}`).at(-1)!.body).toEqual({ version: 5, about_us: 'Sample about us, typed here.' });
    expect(backend.org.bio).toBe('Changed on another device.');
  });

  test(`/${locale}/workspace/profile: a provider's categories and area; a refusal is shown in the API's words`, async ({ page, baseURL }) => {
    await start(page, baseURL!, 'provider');
    await open(page, locale, '/workspace/profile');
    const services = page.getByRole('region', { name: p.servicesTitle });
    await expect(services.getByRole('checkbox', { name: locale === 'ar' ? 'فني تكييف' : 'AC technician' })).toBeChecked();
    backend.queue('PATCH /organizations/{id}', {
      status: 409,
      body: { error: { code: 'ILLEGAL_TRANSITION', message: 'Sample answer: this category still has upcoming bookings.', request_id: 'req-1', details: [] } },
    });
    await services.getByRole('checkbox', { name: locale === 'ar' ? 'فني تكييف' : 'AC technician' }).uncheck();
    await services.getByRole('button', { name: p.sendForReview }).click();
    await expect(services.getByRole('alert')).toHaveText('Sample answer: this category still has upcoming bookings.');
    expect(backend.callsTo('PATCH', `/organizations/${BIZ.org}`).at(-1)!.body).toEqual({ version: 4, service_categories: ['plumber'] });
    expect(await seriousAxe(page)).toEqual([]);
  });

  test(`/${locale}/workspace: a maintenance provider alone has its workspace (as the app's T293): bookings and its profile`, async ({ page, baseURL }) => {
    await start(page, baseURL!, 'provider');
    await open(page, locale, '/workspace', '/workspace/bookings');
    const nav = page.getByRole('navigation', { name: w.navLabel });
    await expect(nav.getByRole('link')).toHaveText([w.nav.bookings, w.nav.profile]);
    await expect(page.getByRole('table', { name: w.bookings.caption }).getByRole('row')).toHaveCount(5);
    await nav.getByRole('link', { name: w.nav.profile }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/workspace/profile$`));
    await expect(page.getByRole('heading', { level: 1, name: p.title })).toBeVisible();
    await expect(page.getByRole('region', { name: p.liveTitle })).toContainText('Sample Maintenance LLC');
    await expect(page.getByRole('region', { name: p.servicesTitle }).getByRole('checkbox', { name: locale === 'ar' ? 'سباك' : 'Plumber' })).toBeChecked();
    expect(await seriousAxe(page)).toEqual([]);
    expect(backend.callsTo('GET', '/me/engagements')).toHaveLength(0);
    expect(backend.callsTo('GET', '/me/projects')).toHaveLength(0);
  });

  test(`/${locale}/workspace/profile: a professional that is also a provider edits services on the provider's company`, async ({ page, baseURL }) => {
    await start(page, baseURL!, 'mixed');
    await open(page, locale, '/workspace/profile');
    await expect(page.getByRole('region', { name: p.liveTitle })).toContainText('Sample Developments LLC');
    const services = page.getByRole('region', { name: p.servicesTitle });
    await expect(services).toContainText('Sample Services LLC');
    await expect(services.getByRole('checkbox', { name: locale === 'ar' ? 'تنظيف المسابح' : 'Pool cleaning' })).toBeChecked();
    await services.getByRole('checkbox', { name: locale === 'ar' ? 'سباك' : 'Plumber' }).check();
    await services.getByRole('button', { name: p.sendForReview }).click();
    await expect(services.getByText(p.inReview)).toBeVisible();
    expect(backend.callsTo('PATCH', `/organizations/${BIZ.serviceOrg}`)[0]!.body).toEqual({ version: 9, service_categories: ['pool', 'plumber'] });
    expect(backend.callsTo('PATCH', `/organizations/${BIZ.org}`)).toHaveLength(0);
    expect(await seriousAxe(page)).toEqual([]);
  });

  test(`/${locale}/workspace/projects: the table with state chips, a new project and an edit, both visible after review`, async ({ page, baseURL }) => {
    const t = w.projects;
    await start(page, baseURL!, 'development');
    await open(page, locale, '/workspace/projects');
    const table = page.getByRole('table', { name: t.caption });
    await expect(table.getByRole('row')).toHaveCount(5);
    const change = table.getByRole('row').filter({ hasText: 'Sample Bawshar Towers' });
    await expect(change.getByRole('cell').nth(3)).toHaveText(w.stages.live);
    await expect(change.getByRole('cell').nth(4)).toHaveText(t.changeInReview);
    const refused = table.getByRole('row').filter({ hasText: 'Sample Salalah Farms' });
    await expect(refused.getByRole('cell').nth(3)).toContainText(MESSAGES[locale].documents.reason.replace('{reason}', MESSAGES[locale].documents.reasons.PHOTOS_MISMATCH));
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`projects-${locale}.png`, { fullPage: true });

    await page.getByRole('group', { name: w.common.filtersLabel }).getByRole('link', { name: t.filters.changes }).click();
    await expect(table.getByRole('row')).toHaveCount(2);

    // New: the fields the type takes; the draft survives a reload; then one POST with an Idempotency-Key.
    await page.goto(`/${locale}/workspace/projects/new`);
    await page.getByLabel(t.form.name).fill('Sample Seeb Gardens');
    await page.getByLabel(t.form.type).selectOption('land');
    await expect(page.getByLabel(t.form.bedrooms)).toHaveCount(0);
    await page.getByLabel(t.form.land_sqm).fill('600');
    // The draft is written 1 s after the last change: wait until it holds what was typed, then reload.
    await expect.poll(() => draftOf(page, 'project-new'), { timeout: 5000 }).toMatchObject({ name: 'Sample Seeb Gardens', property_type: 'land', land_sqm: '600' });
    await page.reload();
    await expect(page.getByLabel(t.form.name)).toHaveValue('Sample Seeb Gardens');
    await page.getByLabel(t.form.governorate).selectOption(BIZ.muscat);
    await page.getByLabel(t.form.wilayat).selectOption(BIZ.seeb);
    await page.getByLabel(t.form.lat).fill('23.67');
    await page.getByLabel(t.form.lng).fill('58.18');
    expect(await seriousAxe(page)).toEqual([]);
    await page.getByRole('button', { name: t.send }).click();
    await expect(page.getByText(t.created)).toBeVisible();
    await expect(page.getByText(t.visibleAfterReview)).toBeVisible();
    const created = backend.callsTo('POST', '/me/projects');
    expect(created).toHaveLength(1);
    expect(created[0]!.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(created[0]!.body).toEqual({
      name: 'Sample Seeb Gardens',
      property_type: 'land',
      bedrooms: null,
      bathrooms: null,
      land_sqm: 600,
      area_sqm: null,
      wilayat_id: BIZ.seeb,
      area_id: null,
      location: { lat: 23.67, lng: 58.18 },
    });

    // Edit: only the changed field with the version read.
    await page.goto(`/${locale}/workspace/projects/${BIZ.projectLive}`);
    await expect(page.getByLabel(t.form.bedrooms)).toHaveValue('4');
    await page.getByLabel(t.form.bedrooms).fill('5');
    await page.getByRole('button', { name: t.send }).click();
    await expect(page.getByText(t.changeSent)).toBeVisible();
    expect(backend.callsTo('PATCH', `/me/projects/${BIZ.projectLive}`)[0]!.body).toEqual({ version: 2, bedrooms: 5 });
  });

  test(`/${locale}/workspace/projects: a construction firm has no projects; ROLE_NOT_APPROVED opens the verification status`, async ({ page, baseURL }) => {
    await start(page, baseURL!, 'construction');
    await open(page, locale, '/workspace/projects');
    await expect(page.getByRole('navigation', { name: w.navLabel }).getByRole('link')).toHaveText([w.nav.engagements, w.nav.profile]);
    await expect(page.getByText(w.projects.developersOnly)).toBeVisible();
    // The form pages too: nothing is read and nothing can be sent.
    await page.goto(`/${locale}/workspace/projects/new`);
    await expect(page.getByText(w.projects.developersOnly)).toBeVisible();
    await expect(page.getByRole('button', { name: w.projects.send })).toHaveCount(0);
    await page.goto(`/${locale}/workspace/projects/${BIZ.projectLive}`);
    await expect(page.getByText(w.projects.developersOnly)).toBeVisible();
    expect(backend.callsTo('GET', '/me/projects')).toHaveLength(0);
  });

  test(`/${locale}/workspace/projects: a grant no longer approved opens the verification status`, async ({ page, baseURL }) => {
    await start(page, baseURL!, 'development');
    backend.roleNotApproved = true;
    await open(page, locale, '/workspace/projects', '/verification');
  });

  test(`/${locale}/workspace/engagements: the table and filters; confirm and decline on the detail page`, async ({ page, baseURL }) => {
    const t = w.engagements;
    await start(page, baseURL!, 'development');
    await open(page, locale, '/workspace/engagements');
    const table = page.getByRole('table', { name: t.caption });
    await expect(table.getByRole('row')).toHaveCount(4);
    expect(new URLSearchParams(backend.callsTo('GET', '/me/engagements')[0]!.query).get('as')).toBe('professional');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`engagements-${locale}.png`, { fullPage: true });

    await page.getByRole('group', { name: w.common.filtersLabel }).getByRole('link', { name: t.filters.requested }).click();
    await expect(table.getByRole('row')).toHaveCount(2);
    expect(new URLSearchParams(backend.callsTo('GET', '/me/engagements').at(-1)!.query).get('state')).toBe('requested');

    await table.getByRole('link', { name: 'Sample Client One' }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/workspace/engagements/${BIZ.engagementRequested}$`));
    await expect(page.getByText('We worked together on a villa in Seeb.')).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await page.getByRole('button', { name: t.actions.confirm }).click();
    await expect(page.getByText(t.done.confirm)).toBeVisible();
    expect(backend.callsTo('PATCH', `/engagements/${BIZ.engagementRequested}`)[0]!.body).toEqual({ action: 'confirm' });
    await expect(page.getByRole('button', { name: t.actions.decline })).toHaveCount(0);
    await expect(page.getByText(w.common.noActions)).toBeVisible();
  });

  test(`/${locale}/workspace/bookings: state filters, confirm, complete with the amount, and a cancelled booking refreshed`, async ({ page, baseURL }) => {
    const t = w.bookings;
    await start(page, baseURL!, 'provider');
    await open(page, locale, '/workspace/bookings');
    const table = page.getByRole('table', { name: t.caption });
    await expect(table.getByRole('row')).toHaveCount(5);
    expect(new URLSearchParams(backend.callsTo('GET', '/me/bookings')[0]!.query).get('as')).toBe('provider');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`bookings-${locale}.png`, { fullPage: true });

    await page.getByRole('group', { name: w.common.filtersLabel }).getByRole('link', { name: t.filters.confirmed }).click();
    await expect(table.getByRole('row')).toHaveCount(2);
    expect(new URLSearchParams(backend.callsTo('GET', '/me/bookings').at(-1)!.query).get('state')).toBe('confirmed');

    // Complete with the amount paid, through the dialog.
    await table.getByRole('link', { name: 'Sample Customer Two' }).click();
    await page.getByRole('button', { name: t.actions.complete }).click();
    const dialog = page.getByRole('dialog', { name: t.ask.complete });
    await dialog.getByLabel(t.amountLabel).fill('25.5');
    expect(await seriousAxe(page)).toEqual([]);
    await dialog.getByRole('button', { name: t.actions.complete }).click();
    await expect(page.getByText(t.done.complete)).toBeVisible();
    expect(backend.callsTo('PATCH', `/maintenance/bookings/${BIZ.bookingConfirmed}`)[0]!.body).toEqual({ action: 'complete', amount_omr: '25.500' });

    // Confirm a request.
    await page.goto(`/${locale}/workspace/bookings/${BIZ.bookingRequested}`);
    await page.getByRole('button', { name: t.actions.confirm }).click();
    await expect(page.getByText(t.done.confirm)).toBeVisible();
    await expect(page.getByRole('button', { name: t.actions.complete })).toBeVisible();

    // The customer cancelled meanwhile: ILLEGAL_TRANSITION, the booking is read again and shows its new state.
    await page.goto(`/${locale}/workspace/bookings/${BIZ.bookingCancelledMeanwhile}`);
    await expect(page.getByRole('button', { name: t.actions.confirm })).toBeVisible();
    Object.assign(backend.bookings.find((item) => item.id === BIZ.bookingCancelledMeanwhile)!, { state: 'cancelled', cancelled_by: 'requester' });
    await page.getByRole('button', { name: t.actions.confirm }).click();
    await expect(page.getByText(w.common.problems.changed)).toBeVisible();
    await expect(page.getByText(t.states.cancelled, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: t.actions.confirm })).toHaveCount(0);

    // Either party may cancel a confirmed booking (updateBooking): the provider too, after asking.
    await page.goto(`/${locale}/workspace/bookings/${BIZ.bookingRequested}`);
    await page.getByRole('button', { name: t.actions.cancel }).click();
    await page.getByRole('dialog', { name: t.ask.cancel }).getByRole('button', { name: t.actions.cancel }).click();
    await expect(page.getByText(t.done.cancel)).toBeVisible();
    expect(backend.callsTo('PATCH', `/maintenance/bookings/${BIZ.bookingRequested}`).at(-1)!.body).toEqual({ action: 'cancel' });
    // A booking notification opens the customer page (T324): as the provider it has no actions there and links here.
    await page.goto(`/${locale}/bookings/${BIZ.bookingConfirmed}`);
    await expect(page.getByText(MESSAGES[locale].bookingPage.providerSide)).toBeVisible();
    await expect(page.getByRole('link', { name: MESSAGES[locale].bookingPage.openWorkspace })).toHaveAttribute('href', `/${locale}/workspace/bookings/${BIZ.bookingConfirmed}`);
  });

  test(`/${locale}/workspace: an Aqarati Broker sees its badge and a link to its public page`, async ({ page, baseURL }) => {
    await start(page, baseURL!, 'broker');
    await open(page, locale, '/workspace', '/workspace/listings');
    await expect(page.getByText(MESSAGES[locale].cards.aqaratiBroker, { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: w.brokerPage })).toHaveAttribute('href', `/${locale}/brokers/${BIZ.brokerGrant}`);
  });
}
