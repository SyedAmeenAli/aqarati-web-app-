import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, test } from '../support/test';
import type { Messages as Texts } from '../../src/lib/messages';
import { USER } from '../session/fake-backend';
import { FILES } from '../verification/fake-documents';
import { IDS, ListingFormBackend, PLACES } from './fake-listing-form';

// The listing form (W6) against the stand-ins for Firebase and the API (fake-listing-form.ts), in English and Arabic,
// with axe and screenshots: a new listing step by step (the attribute matrix, places, pin, deed, documents, one
// Idempotency-Key per submit intent), its draft (restored, never the deed number, cleared on submit), the API's
// refusals (DUPLICATE_LISTING, VALIDATION_FAILED with a summary linking to the fields), and the edit of a live listing
// (a change set; the live values stay). Synthetic data only. The page text is read from the message files.

const MESSAGES = { en: JSON.parse(readFileSync('messages/en.json', 'utf8')) as Texts, ar: JSON.parse(readFileSync('messages/ar.json', 'utf8')) as Texts };
const SIGN_IN = {
  en: { email: 'Email', password: 'Password', signIn: 'Sign in' },
  ar: { email: 'البريد الإلكتروني', password: 'كلمة المرور', signIn: 'تسجيل الدخول' },
};
type Locale = keyof typeof MESSAGES;

let backend: ListingFormBackend;

test.beforeEach(async ({ context, baseURL }) => {
  backend = new ListingFormBackend(new URL(baseURL!).origin);
  await backend.install(context);
  // The local server has no browser Maps key: the pin is typed as degrees (no live map tiles in the screenshots).
  await context.route(/^https:\/\/maps\.googleapis\.com\//, (route) => route.abort());
});

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

/** Opens a page behind the guards: sign-in first, then back. These pages are never stored. */
async function open(page: Page, locale: Locale, path: string, landing = path, keep = false) {
  const t = SIGN_IN[locale];
  const response = await page.goto(`/${locale}${path}`);
  expect(response!.headers()['cache-control']).toMatch(/private.*no-store|no-store.*private/);
  await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=`));
  await page.getByLabel(t.email).fill(USER.email);
  await page.getByLabel(t.password, { exact: true }).fill(USER.password);
  if (keep) await page.getByLabel(MESSAGES[locale].signIn.keepSignedIn).check();
  await page.getByRole('button', { name: t.signIn }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}${landing.replace(/[?]/g, '\\?')}$`));
}

/** Another user signs in on the same browser: the stored Firebase user changes and this page never sees a sign-out. */
function switchUser(page: Page, uid: string) {
  return page.evaluate(
    (next) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('firebaseLocalStorageDb');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction('firebaseLocalStorage', 'readwrite');
          const store = transaction.objectStore('firebaseLocalStorage');
          const all = store.getAll();
          all.onsuccess = () => {
            for (const record of all.result as { fbase_key: string; value: unknown }[]) {
              if (record.fbase_key.startsWith('firebase:authUser:')) store.put({ ...record, value: { ...(record.value as object), uid: next } });
            }
          };
          transaction.oncomplete = () => {
            request.result.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    uid,
  );
}

/** Every draft value of this browser (IndexedDB aqarati-drafts), by form. */
function drafts(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Record<string, Record<string, unknown>>>((resolve, reject) => {
        const request = indexedDB.open('aqarati-drafts');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('drafts')) {
            db.close();
            return resolve({});
          }
          const all = db.transaction('drafts').objectStore('drafts').getAll();
          all.onsuccess = () => {
            db.close();
            resolve(Object.fromEntries((all.result as { key: string; values: Record<string, unknown> }[]).map((record) => [record.key.split(':')[1], record.values])));
          };
          all.onerror = () => reject(all.error);
        };
      }),
  );
}

for (const locale of ['en', 'ar'] as const) {
  const w = MESSAGES[locale].workspace;
  const f = w.listingForm;
  const types = MESSAGES[locale].listing;
  const docs = MESSAGES[locale].documents;
  const steps = (page: Page) => page.getByRole('list', { name: f.progressLabel });
  const heading = (page: Page, step: keyof typeof f.headings) => page.getByRole('heading', { level: 2, name: f.headings[step] });
  const next = (page: Page) => page.getByRole('button', { name: f.next, exact: true });

  /** The type and details steps of a villa for sale. */
  async function typeAndDetails(page: Page) {
    await page.getByLabel(f.category).selectOption({ label: types.categories.residential });
    await page.getByLabel(f.listingType).selectOption({ label: types.purposes.buy });
    await page.getByLabel(f.propertyType).selectOption({ label: types.types.villa });
    await next(page).click();
    await expect(heading(page, 'details')).toBeVisible();
    await page.getByLabel(f.fields.title, { exact: true }).fill('Sample villa near the beach');
    await page.getByLabel(f.fields.description, { exact: true }).fill('A synthetic villa with a majlis.');
    await page.getByLabel(f.fields.price, { exact: true }).fill('١٣٢٥٠٠٫٥');
    await page.getByLabel(f.fields.area_sqm, { exact: true }).fill('310');
    await page.getByLabel(f.optional.replace('{label}', f.fields.land_sqm)).fill('450');
    await page.getByLabel(f.fields.beds, { exact: true }).fill('3');
    await page.getByLabel(f.fields.baths, { exact: true }).fill('4');
  }

  async function locationDeedDocuments(page: Page) {
    await next(page).click();
    await expect(heading(page, 'location')).toBeVisible();
    await page.getByLabel(f.fields.governorate).selectOption({ label: locale === 'ar' ? 'مسقط' : 'Muscat' });
    await page.getByLabel(f.fields.wilayat).selectOption({ label: locale === 'ar' ? 'بوشر' : 'Bawshar' });
    await page.getByLabel(f.pin.lat).fill('23.6012');
    await page.getByLabel(f.pin.lng).fill('58.3951');
    await next(page).click();
    await expect(heading(page, 'deed')).toBeVisible();
    await page.getByLabel(f.fields.title_deed_number).fill('123/45-678 A');
    await next(page).click();
    await expect(heading(page, 'documents')).toBeVisible();
    await page.getByLabel(`${docs.choose} (${docs.types.owner_authorisation})`).setInputFiles(FILES.pdf());
    await expect(page.getByText(docs.states.uploaded)).toBeVisible();
    await next(page).click();
    await expect(heading(page, 'review')).toBeVisible();
  }

  test(`/${locale}/workspace/listings/new: a listing step by step, sent once with one key`, async ({ page }) => {
    await open(page, locale, '/workspace/listings');
    await page.getByRole('link', { name: f.newListing }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/workspace/listings/new$`));
    await expect(page.getByRole('heading', { level: 1, name: f.newTitle })).toBeVisible();
    await expect(steps(page).getByRole('listitem')).toHaveCount(6);
    await expect(steps(page).locator('[aria-current="step"]')).toContainText(f.stages.type);

    // Next with nothing chosen: the step stays and says why.
    await next(page).click();
    await expect(page.getByText(f.problems.choose).first()).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`listing-new-type-${locale}.png`, { fullPage: true });

    await typeAndDetails(page);
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`listing-new-details-${locale}.png`, { fullPage: true });
    await locationDeedDocuments(page);
    // The review shows what will be sent; the deed number only as "Entered".
    const review = page.getByRole('main');
    await expect(review).toContainText('Sample villa near the beach');
    await expect(review).toContainText(f.review.deedEntered);
    await expect(review).not.toContainText('123/45-678 A');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`listing-new-review-${locale}.png`, { fullPage: true });

    // No answer: sending again is the same listing, with the same key.
    backend.formAnswer('POST /properties', { status: 0 });
    await page.getByRole('button', { name: f.submit }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(f.sendProblems.network);
    await page.getByRole('button', { name: f.submit }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(f.created);
    const sent = backend.formCallsTo('POST', '/properties');
    expect(sent).toHaveLength(2);
    expect(sent[0]!.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent[1]!.idempotencyKey).toBe(sent[0]!.idempotencyKey);
    const documentIds = (sent[1]!.body as { document_ids: string[] }).document_ids;
    expect(sent[1]!.body).toEqual({
      listed_via: 'agent',
      category: 'residential',
      listing_type: 'buy',
      property_type: 'villa',
      title: 'Sample villa near the beach',
      description: 'A synthetic villa with a majlis.',
      price: '132500.500',
      currency: 'OMR',
      governorate_id: PLACES.muscat,
      wilayat_id: PLACES.bawshar,
      area_id: null,
      point: { lat: 23.6012, lng: 58.3951 },
      area_sqm: 310,
      land_sqm: 450,
      beds: 3,
      baths: 4,
      title_deed_number: '123/45-678 A',
      unit_ref: null,
      document_ids: documentIds,
    });
    expect(documentIds).toHaveLength(1);
    expect(backend.formCallsTo('POST', '/documents/listing')[0]!.contentType).toMatch(/^multipart\/form-data/);
    await expect(page.getByRole('link', { name: f.openListing })).toHaveAttribute('href', `/${locale}/workspace/listings/${PLACES.created}`);
    // Sent: the draft is gone.
    await expect.poll(async () => Object.keys(await drafts(page))).not.toContain('listing-new');
  });

  test(`/${locale}/workspace/listings/new: only the fields the property type takes are shown`, async ({ page }) => {
    await open(page, locale, '/workspace/listings/new');
    await page.getByLabel(f.category).selectOption({ label: types.categories.commercial });
    // The deal and type lists follow the market (Commercial offers no Invest).
    await expect(page.getByLabel(f.listingType).locator('option')).toHaveText([f.choose, types.purposes.buy, types.purposes.rent]);
    await page.getByLabel(f.listingType).selectOption({ label: types.purposes.buy });
    await page.getByLabel(f.propertyType).selectOption({ label: types.types.land });
    await next(page).click();
    await expect(page.getByLabel(f.fields.land_sqm, { exact: true })).toBeVisible();
    await expect(page.getByLabel(f.fields.area_sqm, { exact: true })).toHaveCount(0);
    await expect(page.getByLabel(f.fields.beds, { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: f.previous }).click();
    await page.getByLabel(f.propertyType).selectOption({ label: types.types.office });
    await next(page).click();
    await expect(page.getByLabel(f.fields.area_sqm, { exact: true })).toBeVisible();
    await expect(page.getByLabel(f.fields.land_sqm, { exact: true })).toHaveCount(0);
    await expect(page.getByLabel(f.fields.baths, { exact: true })).toHaveCount(0);
  });

  test(`/${locale}/workspace/listings/new: the draft comes back after the page is closed, never with the deed number`, async ({ page }) => {
    await open(page, locale, '/workspace/listings/new');
    await typeAndDetails(page);
    await next(page).click();
    await page.getByLabel(f.fields.governorate).selectOption({ label: locale === 'ar' ? 'مسقط' : 'Muscat' });
    await page.getByLabel(f.fields.wilayat).selectOption({ label: locale === 'ar' ? 'بوشر' : 'Bawshar' });
    await page.getByLabel(f.pin.lat).fill('23.6012');
    await page.getByLabel(f.pin.lng).fill('58.3951');
    await next(page).click();
    await page.getByLabel(f.fields.title_deed_number).fill('AB-123456');
    await page.getByLabel(f.fields.unit_ref).fill('Villa 7');
    await expect.poll(async () => (await drafts(page))['listing-new']?.unit_ref).toBe('Villa 7');
    const saved = (await drafts(page))['listing-new']!;
    expect(saved.title).toBe('Sample villa near the beach');
    expect(JSON.stringify(saved)).not.toContain('123456');
    expect(Object.keys(saved).some((name) => /deed|document|file/.test(name))).toBe(false);

    // The browser is closed and the form opened again: everything but the deed number is back, on the deed step.
    await page.goto(`/${locale}/workspace/listings/new`);
    await expect(page.getByText(f.draftRestored)).toBeVisible();
    await expect(heading(page, 'deed')).toBeVisible();
    await expect(page.getByLabel(f.fields.title_deed_number)).toHaveValue('');
    await expect(page.getByLabel(f.fields.unit_ref)).toHaveValue('Villa 7');
    await page.getByRole('button', { name: f.previous }).click();
    await page.getByRole('button', { name: f.previous }).click();
    await expect(page.getByLabel(f.fields.title, { exact: true })).toHaveValue('Sample villa near the beach');
  });

  test(`/${locale}/workspace/listings/new: DUPLICATE_LISTING and VALIDATION_FAILED show on their fields, with a summary`, async ({ page }) => {
    await open(page, locale, '/workspace/listings/new');
    await typeAndDetails(page);
    await locationDeedDocuments(page);

    backend.formAnswer('POST /properties', { status: 409, body: { error: { code: 'DUPLICATE_LISTING', message: 'Duplicate', request_id: 'req-dup', details: [] } } });
    await page.getByRole('button', { name: f.submit }).click();
    await expect(heading(page, 'deed')).toBeVisible();
    await expect(page.getByText(f.refusals.duplicate)).toBeVisible();
    await expect(page.getByRole('link', { name: f.duplicateLink })).toHaveAttribute('href', `/${locale}/workspace/listings`);
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`listing-duplicate-${locale}.png`, { fullPage: true });

    // A new deed number: a new intent, with a new key; the API refuses two fields.
    await page.getByLabel(f.fields.title_deed_number).fill('AB-654321');
    await next(page).click();
    await next(page).click();
    backend.formAnswer('POST /properties', {
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Invalid',
          request_id: 'req-val',
          details: [
            { field: 'body.title', code: 'TOO_SHORT' },
            { field: 'body.price', code: 'INVALID' },
          ],
        },
      },
    });
    await page.getByRole('button', { name: f.submit }).click();
    const summary = page.getByRole('main').getByRole('alert').filter({ hasText: f.summaryTitle });
    await expect(summary.getByRole('link')).toHaveText([`${f.fields.title}: ${f.refusals.invalid}`, `${f.fields.price}: ${f.refusals.invalid}`]);
    const keys = backend.formCallsTo('POST', '/properties').map((call) => call.idempotencyKey);
    expect(keys[1]).not.toBe(keys[0]);
    await summary.getByRole('link').nth(1).click();
    await expect(page.getByLabel(f.fields.price, { exact: true })).toBeFocused();
    expect(await seriousAxe(page)).toEqual([]);
  });

  test(`/${locale}/workspace/listings/[id]/edit: a live listing's change goes to review and the live values stay`, async ({ page }) => {
    await open(page, locale, `/workspace/listings/${IDS.liveRent}`);
    await page.getByRole('link', { name: w.manage.edit }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/workspace/listings/${IDS.liveRent}/edit$`));
    await expect(page.getByRole('heading', { level: 1, name: f.editTitle })).toBeVisible();
    await expect(page.getByText(f.edit.liveBanner)).toBeVisible();
    const live = page.getByRole('region', { name: f.edit.liveTitle });
    await expect(live).toContainText('Sample apartment for rent');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`listing-edit-${locale}.png`, { fullPage: true });

    await page.getByRole('button', { name: f.review.edit.replace('{section}', f.stages.details) }).click();
    await expect(page.getByText(f.edit.toReview).first()).toBeVisible();
    await page.getByLabel(f.fields.title, { exact: true }).fill('Sample apartment with a sea view');
    await page.getByRole('button', { name: f.next, exact: true }).click();
    await page.getByRole('button', { name: f.edit.save }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(f.edit.sentForReview);
    expect(backend.formCallsTo('PATCH', `/properties/${IDS.liveRent}`).map((call) => call.body)).toEqual([{ version: 3, title: 'Sample apartment with a sea view' }]);
    // The live page keeps the approved values until a reviewer approves the change.
    await expect(live).toContainText('Sample apartment for rent');
    await page.goto(`/${locale}/workspace/listings/${IDS.liveRent}`);
    await expect(page.getByText(w.manage.changeInReview)).toBeVisible();
  });

  test(`/${locale}/workspace/listings/new at 375 px: an address instead of a pin, a document that is gone, and Start over`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await open(page, locale, '/workspace/listings/new');
    await typeAndDetails(page);
    await next(page).click();
    // Next with nothing chosen: the first field has the focus and says why.
    await next(page).click();
    await expect(page.getByLabel(f.fields.governorate)).toBeFocused();
    await expect(page.getByLabel(f.fields.governorate)).toHaveAccessibleDescription(f.problems.choose);
    expect(await seriousAxe(page)).toEqual([]);
    await page.getByLabel(f.fields.governorate).selectOption({ label: locale === 'ar' ? 'مسقط' : 'Muscat' });
    await page.getByLabel(f.fields.wilayat).selectOption({ label: locale === 'ar' ? 'بوشر' : 'Bawshar' });
    await page.getByRole('button', { name: f.pin.skip }).click();
    await expect(page.getByLabel(f.pin.lat)).toHaveCount(0);
    await page.getByLabel(f.fields.address, { exact: true }).fill('Way 1234, Al Khuwair');
    await next(page).click();
    await page.getByLabel(f.fields.title_deed_number).fill('AB-123456');
    await next(page).click();
    // Next without a document: the step stays and says so.
    await next(page).click();
    await expect(page.getByText(f.problems.documents)).toBeVisible();
    await page.getByLabel(`${docs.choose} (${docs.types.title_deed})`).setInputFiles(FILES.pdf());
    await expect(page.getByText(docs.states.uploaded)).toBeVisible();
    await next(page).click();
    await expect(heading(page, 'review')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await seriousAxe(page)).toEqual([]);

    // The document was deleted meanwhile (24 hours without a listing): back on its step, to upload it again.
    backend.formAnswer('POST /properties', { status: 404, body: { error: { code: 'NOT_FOUND', message: 'Not found', request_id: 'req-doc', details: [] } } });
    await page.getByRole('button', { name: f.submit }).click();
    await expect(heading(page, 'documents')).toBeVisible();
    await expect(page.getByText(f.refusals.documentGone)).toBeVisible();
    await expect(page.getByText(docs.states.uploaded)).toHaveCount(0);
    const body = backend.formCallsTo('POST', '/properties')[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({ address_text: 'Way 1234, Al Khuwair', title_deed_number: 'AB-123456' });
    expect(body).not.toHaveProperty('point');

    // Start over asks first, then clears the form and its draft.
    await page.getByRole('button', { name: f.startOver }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: f.startOverKeep }).click();
    await expect(heading(page, 'documents')).toBeVisible();
    await page.getByRole('button', { name: f.startOver }).click();
    await dialog.getByRole('button', { name: f.startOver }).click();
    await expect(heading(page, 'type')).toBeVisible();
    await expect(page.getByLabel(f.category)).toHaveValue('');
    await expect.poll(async () => Object.keys(await drafts(page))).not.toContain('listing-new');
  });

  test(`/${locale}/workspace/listings/[id]/edit: saved elsewhere first, what was typed is kept; a price applies at once`, async ({ page }) => {
    await open(page, locale, `/workspace/listings/${IDS.liveRent}/edit`);
    // Nothing typed: nothing is sent.
    await page.getByRole('button', { name: f.edit.save }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(f.edit.nothingChanged);
    expect(backend.formCallsTo('PATCH', `/properties/${IDS.liveRent}`)).toHaveLength(0);

    await page.getByRole('button', { name: f.review.edit.replace('{section}', f.stages.details) }).click();
    await page.getByLabel(f.fields.price, { exact: true }).fill('475');
    await next(page).click();
    const listing = backend.listings.find((item) => item.id === IDS.liveRent)!;
    listing.title = 'Title saved on the phone';
    listing.owner_view.version = 4;
    await page.getByRole('button', { name: f.edit.save }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(f.sendProblems.stale);
    await expect(page.getByRole('region', { name: f.edit.liveTitle })).toContainText('Title saved on the phone');
    await page.getByRole('button', { name: f.edit.save }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(f.edit.saved);
    expect(backend.formCallsTo('PATCH', `/properties/${IDS.liveRent}`).map((call) => call.body)).toEqual([
      { version: 3, price: '475.000' },
      { version: 4, price: '475.000' },
    ]);
  });

  test(`/${locale}/workspace/listings/[id]/edit: direct when changes were asked for, closed while a change is in review or the listing has ended`, async ({ page }) => {
    await open(page, locale, `/workspace/listings/${IDS.needsChanges}/edit`);
    await expect(page.getByText(f.edit.directNote)).toBeVisible();
    await expect(page.getByRole('region', { name: f.edit.liveTitle })).toHaveCount(0);
    await page.getByRole('button', { name: f.review.edit.replace('{section}', f.stages.details) }).click();
    await page.getByLabel(f.fields.title, { exact: true }).fill('Sample land with its real title');
    await next(page).click();
    await page.getByRole('button', { name: f.edit.save }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(f.edit.saved);

    for (const [id, text] of [
      [IDS.liveChange, f.edit.changeOpen],
      [IDS.inReview, f.edit.lockedInReview],
      [IDS.expired, f.edit.lockedExpired],
    ] as const) {
      await page.goto(`/${locale}/workspace/listings/${id}/edit`);
      await expect(page.getByText(text)).toBeVisible();
      await expect(page.getByRole('button', { name: f.edit.save })).toHaveCount(0);
    }
  });

  test(`/${locale}/workspace/listings/new: another user of the same browser never sees what was typed or uploaded`, async ({ page }) => {
    await open(page, locale, '/workspace/listings/new', undefined, true);
    // Opened again: the session now comes from this browser's storage, which the page watches.
    await page.goto(`/${locale}/workspace/listings/new`);
    await typeAndDetails(page);
    await locationDeedDocuments(page);
    const before = backend.meRequests().length;
    await switchUser(page, 'uid-sample-2');
    await expect.poll(() => backend.meRequests().length).toBeGreaterThan(before);
    // The form starts again for the new user: first step, nothing chosen.
    await expect(heading(page, 'type')).toBeVisible();
    await expect(page.getByLabel(f.category)).toHaveValue('');
    await expect(page.getByText(f.draftRestored)).toHaveCount(0);
    await expect(page.getByRole('button', { name: f.startOver })).toHaveCount(0);
  });

  test(`/${locale}/workspace/listings/new: Start over removes the draft at once`, async ({ page }) => {
    await open(page, locale, '/workspace/listings/new');
    await typeAndDetails(page);
    await expect.poll(async () => (await drafts(page))['listing-new']?.baths).toBe('4');
    await page.getByRole('button', { name: f.startOver }).click();
    await page.getByRole('dialog').getByRole('button', { name: f.startOver }).click();
    await expect(heading(page, 'type')).toBeVisible();
    await page.getByRole('link', { name: f.back }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/workspace/listings$`));
    expect(Object.keys(await drafts(page))).not.toContain('listing-new');
    // What is typed after it is kept again.
    await page.goto(`/${locale}/workspace/listings/new`);
    await page.getByLabel(f.category).selectOption({ label: types.categories.commercial });
    await page.getByRole('button', { name: f.startOver }).click();
    await page.getByRole('dialog').getByRole('button', { name: f.startOver }).click();
    await page.getByLabel(f.category).selectOption({ label: types.categories.agriculture });
    await expect.poll(async () => (await drafts(page))['listing-new']?.category).toBe('agriculture');
  });

  test(`/${locale}/workspace/listings/new: a refused replacement keeps the uploaded document; another deal clears the duplicate answer`, async ({ page }) => {
    await open(page, locale, '/workspace/listings/new');
    await typeAndDetails(page);
    await locationDeedDocuments(page);
    await page.getByRole('button', { name: f.previous }).click();
    await page.getByLabel(`${docs.replace} (${docs.types.owner_authorisation})`).setInputFiles({ name: 'letter.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK synthetic') });
    await expect(page.getByText(docs.errors.wrongType)).toBeVisible();
    await expect(page.getByText(docs.states.uploaded)).toBeVisible();
    await next(page).click();
    await expect(heading(page, 'review')).toBeVisible();

    backend.formAnswer('POST /properties', { status: 409, body: { error: { code: 'DUPLICATE_LISTING', message: 'Duplicate', request_id: 'req-dup', details: [] } } });
    await page.getByRole('button', { name: f.submit }).click();
    await expect(page.getByText(f.refusals.duplicate)).toBeVisible();
    // The same deed may be listed for rent: the answer was about the sale.
    for (let back = 0; back < 3; back++) await page.getByRole('button', { name: f.previous }).click();
    await page.getByLabel(f.listingType).selectOption({ label: types.purposes.rent });
    await page.getByLabel(f.propertyType).selectOption({ label: types.types.villa });
    for (let step = 0; step < 5; step++) await next(page).click();
    await page.getByRole('button', { name: f.submit }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(f.created);
    const sent = backend.formCallsTo('POST', '/properties').map((call) => call.body as { listing_type: string; document_ids: string[] });
    expect(sent.map((body) => body.listing_type)).toEqual(['buy', 'rent']);
    expect(sent[1]!.document_ids).toEqual(sent[0]!.document_ids);
    expect(sent[1]!.document_ids).toHaveLength(1);
  });

  test(`/${locale}/workspace/listings/new: an upload still running, and one that fails after the step, are said`, async ({ page }) => {
    await open(page, locale, '/workspace/listings/new');
    await typeAndDetails(page);
    await locationDeedDocuments(page);
    await page.getByRole('button', { name: f.previous }).click();

    // The replacement is held, then the connection fails.
    let fail = () => {};
    const held = new Promise<void>((resolve) => (fail = resolve));
    await page.route('**/api/v1/documents/listing', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fallback();
      await held;
      await route.abort('connectionfailed');
    });
    await page.getByLabel(`${docs.replace} (${docs.types.owner_authorisation})`).setInputFiles(FILES.pdf());
    await next(page).click();
    await expect(heading(page, 'review')).toBeVisible();
    await expect(page.getByText(f.problems.uploading)).toBeVisible();
    await expect(page.getByRole('button', { name: f.submit })).toBeDisabled();
    fail();
    await expect(page.getByRole('main').getByRole('alert').filter({ hasText: f.problems.uploadFailed })).toBeVisible();
    await expect(page.getByRole('button', { name: f.submit })).toBeEnabled();
  });

  test(`/${locale}/workspace/listings/new: Next waits for the only document`, async ({ page }) => {
    await open(page, locale, '/workspace/listings/new');
    await typeAndDetails(page);
    await page.route('**/api/v1/documents/listing', (route) => (route.request().method() === 'OPTIONS' ? route.fallback() : new Promise<void>(() => {})));
    await next(page).click();
    await page.getByLabel(f.fields.governorate).selectOption({ label: locale === 'ar' ? 'مسقط' : 'Muscat' });
    await page.getByLabel(f.fields.wilayat).selectOption({ label: locale === 'ar' ? 'بوشر' : 'Bawshar' });
    await page.getByLabel(f.pin.lat).fill('23.6012');
    await page.getByLabel(f.pin.lng).fill('58.3951');
    await next(page).click();
    await page.getByLabel(f.fields.title_deed_number).fill('AB-123456');
    await next(page).click();
    await page.getByLabel(`${docs.choose} (${docs.types.title_deed})`).setInputFiles(FILES.pdf());
    await next(page).click();
    await expect(heading(page, 'documents')).toBeVisible();
    await expect(page.getByText(f.problems.uploading)).toBeVisible();
    await expect(page.getByText(f.problems.documents)).toHaveCount(0);
  });

  test(`/${locale}/workspace/listings/[id]/edit: an empty pin asks for a pin only; a listing that could not be read again is not said to be`, async ({ page }) => {
    await open(page, locale, `/workspace/listings/${IDS.liveRent}/edit`);
    await page.getByRole('button', { name: f.review.edit.replace('{section}', f.stages.location) }).click();
    const lat = page.getByLabel(f.pin.lat);
    const pinned = await lat.inputValue();
    await lat.fill('');
    await next(page).click();
    await expect(page.getByText(f.problems.pinOnly)).toBeVisible();
    await expect(page.getByRole('button', { name: f.pin.skip })).toHaveCount(0);
    await lat.fill(pinned);
    await next(page).click();

    await page.getByRole('button', { name: f.review.edit.replace('{section}', f.stages.details) }).click();
    await page.getByLabel(f.fields.price, { exact: true }).fill('475');
    await next(page).click();
    backend.listings.find((item) => item.id === IDS.liveRent)!.owner_view.version = 4;
    await page.route(`**/api/v1/properties/${IDS.liveRent}`, (route) => (route.request().method() === 'GET' ? route.abort('connectionfailed') : route.fallback()));
    await page.getByRole('button', { name: f.edit.save }).click();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText(f.sendProblems.editNetwork, { timeout: 15_000 });
    await expect(page.getByText(f.sendProblems.stale)).toHaveCount(0);
  });
}
