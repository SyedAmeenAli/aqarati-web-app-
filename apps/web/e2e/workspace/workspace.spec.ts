import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { USER } from '../session/fake-backend';
import { IDS, WorkspaceBackend } from './fake-workspace';

// The listings workspace (W6) against the stand-ins for Firebase and the API (fake-workspace.ts), in English and
// Arabic, with axe and screenshots: the table and its filters, load more, the owner page and each action (one
// call, one Idempotency-Key), the viewing times in Muscat time, and the error answers. Synthetic data only.

const T = {
  en: {
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    nav: 'Workspace',
    listingsTab: 'Listings',
    title: 'My listings',
    caption: 'Your listings, newest first',
    columns: ['Photo', 'Listing', 'Type', 'Price', 'State', 'Changes', 'Expires', 'Leads (30 days)'],
    filters: 'Filter by state',
    all: 'All',
    live: 'Live',
    changesFilter: 'Changes pending',
    expiredFilter: 'Expired',
    changeChip: 'Change in review',
    loadMore: 'Load more',
    moreError: 'More listings could not be loaded',
    notEditable: 'This listing cannot be changed now.',
    renewed: 'Renewed until 5 March 2027',
    manage: 'Manage listing',
    inReviewNote: 'Actions return once the review is done.',
    changeNote: 'A change is in review. Buyers see the live version until it is approved.',
    markAs: 'Mark as…',
    withdrawn: 'Withdrawn',
    sold: 'Sold',
    confirm: 'Confirm',
    stale: 'This listing changed elsewhere. It has been read again; check it and try once more.',
    marked: 'Marked as withdrawn',
    renew: 'Renew',
    notRenewable: 'This listing cannot be renewed now.',
    resubmit: 'Resubmit',
    backInReview: 'Back in review',
    photosMismatch: 'Photos do not match the property',
    duplicate: 'Duplicate listing',
    notAvailable: 'This listing is not available',
    notFound: 'Page not found',
    salePrice: 'Agreed price (OMR)',
    availability: 'Availability',
    times: 'Viewing times',
    nextWeek: 'Next week',
    weekRange: '6 Dec – 12 Dec 2026',
    thisWeek: '29 Nov – 5 Dec 2026',
    free: 'Free',
    booked: 'Booked',
    removeFree: 'Remove Monday 7 December, 9:00 AM',
    removeTime: 'Remove time',
    removed: 'Time removed',
    add: 'Add times',
    day: 'Day',
    start: 'Start time',
    length: 'Length',
    inRow: 'Times in a row',
    added: 'Times added: 2',
    requests: 'Viewing requests',
    buyer: 'Sample Buyer',
    verification: 'Verification',
  },
  ar: {
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    signIn: 'تسجيل الدخول',
    nav: 'مساحة العمل',
    listingsTab: 'العقارات',
    title: 'إعلاناتي',
    caption: 'إعلاناتك، الأحدث أولًا',
    columns: ['الصورة', 'الإعلان', 'النوع', 'السعر', 'الحالة', 'التعديلات', 'ينتهي في', 'الاستفسارات (٣٠ يومًا)'],
    filters: 'التصفية حسب الحالة',
    all: 'الكل',
    live: 'منشور',
    changesFilter: 'تعديلات قيد المراجعة',
    expiredFilter: 'منتهي الصلاحية',
    changeChip: 'تعديل قيد المراجعة',
    loadMore: 'تحميل المزيد',
    moreError: 'تعذّر تحميل المزيد من الإعلانات',
    notEditable: 'لا يمكن تغيير هذا الإعلان الآن.',
    renewed: 'تم التجديد حتى ٥ مارس ٢٠٢٧',
    manage: 'إدارة الإعلان',
    inReviewNote: 'تعود الإجراءات بعد انتهاء المراجعة.',
    changeNote: 'هناك تعديل قيد المراجعة. يرى المشترون النسخة المنشورة حتى اعتماده.',
    markAs: 'تحديد الحالة…',
    withdrawn: 'مسحوب',
    sold: 'مُباع',
    confirm: 'تأكيد',
    stale: 'تغيّر هذا الإعلان من مكان آخر. تمت قراءته من جديد؛ راجعه وحاول مرة أخرى.',
    marked: 'تم تحديده كمسحوب',
    renew: 'تجديد',
    notRenewable: 'لا يمكن تجديد هذا الإعلان الآن.',
    resubmit: 'إعادة الإرسال',
    backInReview: 'عاد إلى المراجعة',
    photosMismatch: 'الصور لا تطابق العقار',
    duplicate: 'إعلان مكرر',
    notAvailable: 'هذا الإعلان غير متاح',
    notFound: 'الصفحة غير موجودة',
    salePrice: 'السعر المتفق عليه (ر.ع.)',
    availability: 'المواعيد المتاحة',
    times: 'مواعيد المعاينة',
    nextWeek: 'الأسبوع التالي',
    weekRange: '٦ ديسمبر – ١٢ ديسمبر ٢٠٢٦',
    thisWeek: '٢٩ نوفمبر – ٥ ديسمبر ٢٠٢٦',
    free: 'متاح',
    booked: 'محجوز',
    removeFree: 'إزالة الاثنين، ٧ ديسمبر، ٩:٠٠ ص',
    removeTime: 'إزالة الموعد',
    removed: 'تمت إزالة الموعد',
    add: 'إضافة مواعيد',
    day: 'اليوم',
    start: 'وقت البدء',
    length: 'المدة',
    inRow: 'مواعيد متتالية',
    added: 'عدد المواعيد المضافة: ٢',
    requests: 'طلبات المعاينة',
    buyer: 'Sample Buyer',
    verification: 'التحقق',
  },
} as const;

type Locale = keyof typeof T;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let backend: WorkspaceBackend;

test.beforeEach(async ({ context, baseURL }) => {
  backend = new WorkspaceBackend(new URL(baseURL!).origin);
  await backend.install(context);
});

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

/** Opens a workspace page: the guard sends the visitor to sign in first, then back. Workspace pages are never stored. */
async function open(page: Page, locale: Locale, path: string, landing = path) {
  const t = T[locale];
  const response = await page.goto(`/${locale}${path}`);
  expect(response?.status()).toBe(200);
  expect(response!.headers()['cache-control']).toMatch(/private.*no-store|no-store.*private/);
  await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=`));
  await page.getByLabel(t.email).fill(USER.email);
  await page.getByLabel(t.password, { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: t.signIn }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}${landing.replace(/[?]/g, '\\?')}$`));
}

const table = (page: Page, locale: Locale) => page.getByRole('table', { name: T[locale].caption });

for (const locale of ['en', 'ar'] as const) {
  const t = T[locale];

  test(`/${locale}/workspace: an agent lands on the listings table with headers, caption, states and load more`, async ({ page }) => {
    await open(page, locale, '/workspace', '/workspace/listings');
    const nav = page.getByRole('navigation', { name: t.nav });
    await expect(nav.getByRole('link', { name: t.listingsTab })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1, name: t.title })).toBeVisible();
    const rows = table(page, locale).getByRole('row');
    await expect(table(page, locale).getByRole('columnheader')).toHaveText([...t.columns]);
    await expect(rows).toHaveCount(26);
    // A live listing with a pending change set shows both: the live state and the change in review.
    const changed = rows.filter({ hasText: 'Sample villa with a pending change' });
    await expect(changed.getByRole('cell').nth(4)).toHaveText(t.live);
    await expect(changed.getByRole('cell').nth(5)).toHaveText(t.changeChip);
    await expect(changed.getByRole('link', { name: 'Sample villa with a pending change' })).toHaveAttribute('href', `/${locale}/workspace/listings/${IDS.liveChange}`);
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`listings-${locale}.png`, { fullPage: true });

    await page.getByRole('button', { name: t.loadMore }).click();
    await expect(rows).toHaveCount(33);
    await expect(page.getByRole('button', { name: t.loadMore })).toHaveCount(0);
    expect(backend.callsTo('GET', '/me/properties').map((call) => new URLSearchParams(call.query).get('cursor'))).toEqual([null, '25']);
  });

  test(`/${locale}/workspace/listings: state filters are query parameters sent to the API`, async ({ page }) => {
    await open(page, locale, '/workspace/listings?state=expired');
    const filters = page.getByRole('group', { name: t.filters });
    await expect(filters.getByRole('link', { name: t.expiredFilter })).toHaveAttribute('aria-current', 'true');
    await expect(table(page, locale).getByRole('row')).toHaveCount(2);
    expect(new URLSearchParams(backend.callsTo('GET', '/me/properties')[0]!.query).get('lifecycle_state')).toBe('expired');

    await filters.getByRole('link', { name: t.live, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/workspace/listings\\?state=live$`));
    await expect(table(page, locale).getByRole('row')).toHaveCount(26);
    const live = new URLSearchParams(backend.callsTo('GET', '/me/properties').at(-1)!.query);
    expect([live.get('verification_state'), live.get('lifecycle_state')]).toEqual(['approved', 'active']);

    // Changes pending: approved listings with an open change set (no API filter: kept in the browser).
    await filters.getByRole('link', { name: t.changesFilter }).click();
    await expect(page).toHaveURL(new RegExp(`\\?state=changes$`));
    await expect(table(page, locale).getByRole('row')).toHaveCount(2);
    await expect(table(page, locale).getByRole('row').nth(1)).toContainText('Sample villa with a pending change');

    await filters.getByRole('link', { name: t.all }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/workspace/listings$`));
    await expect(table(page, locale).getByRole('row')).toHaveCount(26);
  });

  test(`/${locale}/workspace/listings at 375 px: cards, no horizontal scroll`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await open(page, locale, '/workspace/listings');
    await expect(page.getByRole('heading', { level: 1, name: t.title })).toBeVisible();
    await expect(table(page, locale)).toBeHidden();
    const cards = page.getByRole('list', { name: t.caption }).getByRole('listitem');
    await expect(cards).toHaveCount(25);
    await expect(cards.first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`listings-375-${locale}.png`, { fullPage: true });
  });

  test(`/${locale}/workspace/listings/[id]: live with a pending change; mark as after VERSION_MISMATCH, one key per intent`, async ({ page }) => {
    backend.listings.find((item) => item.id === IDS.liveChange)!.owner_view.can_renew = false;
    await open(page, locale, `/workspace/listings/${IDS.liveChange}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Sample villa with a pending change' })).toBeVisible();
    await expect(page.getByText(t.changeNote)).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`manage-live-${locale}.png`, { fullPage: true });

    // Someone else changed the listing meanwhile: the first answer is VERSION_MISMATCH.
    backend.queue('POST /properties/{id}/status', { status: 409, body: { error: { code: 'VERSION_MISMATCH', message: 'x', request_id: 'r', details: [] } } });
    await page.getByRole('button', { name: t.markAs }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: t.withdrawn }).check();
    await dialog.getByRole('button', { name: t.confirm }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(t.stale);
    // Read again after the refusal.
    await expect.poll(() => backend.callsTo('GET', `/properties/${IDS.liveChange}`).length).toBe(2);

    await page.getByRole('button', { name: t.markAs }).click();
    await page.getByRole('dialog').getByRole('radio', { name: t.withdrawn }).check();
    await page.getByRole('dialog').getByRole('button', { name: t.confirm }).click();
    await expect(page.getByRole('status').filter({ hasText: t.marked })).toBeVisible();
    const posts = backend.callsTo('POST', `/properties/${IDS.liveChange}/status`);
    expect(posts).toHaveLength(2);
    expect(posts.map((call) => call.body)).toEqual([{ status: 'withdrawn', version: 3 }, { status: 'withdrawn', version: 3 }]);
    for (const call of posts) expect(call.idempotencyKey).toMatch(UUID);
    // Each answered attempt is its own intent: a new key.
    expect(posts[0]!.idempotencyKey).not.toBe(posts[1]!.idempotencyKey);
    await expect(page.getByRole('button', { name: t.markAs })).toHaveCount(0);
  });

  test(`/${locale}/workspace/listings/[id]: renew too early shows the API error and reads the listing again`, async ({ page }) => {
    // The page offered Renew (can_renew), but the API says it is too early: ILLEGAL_TRANSITION NOT_RENEWABLE.
    backend.queue('POST /properties/{id}/renew', {
      status: 409,
      body: { error: { code: 'ILLEGAL_TRANSITION', message: 'x', request_id: 'r', details: [{ field: 'property_id', code: 'NOT_RENEWABLE' }] } },
    });
    await open(page, locale, `/workspace/listings/${IDS.liveChange}`);
    await page.getByRole('button', { name: t.renew }).click();
    await page.getByRole('dialog').getByRole('button', { name: t.renew }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(t.notRenewable);
    await expect.poll(() => backend.callsTo('GET', `/properties/${IDS.liveChange}`).length).toBe(2);
    const [renew] = backend.callsTo('POST', `/properties/${IDS.liveChange}/renew`);
    expect(renew!.idempotencyKey).toMatch(UUID);
    expect(renew!.body).toBeUndefined();
  });

  test(`/${locale}/workspace/listings: a failed "load more" keeps the rows, says so and can be retried`, async ({ page }) => {
    await open(page, locale, '/workspace/listings');
    await expect(table(page, locale).getByRole('row')).toHaveCount(26);
    backend.queue('GET /me/properties', { status: 500, body: { error: { code: 'INTERNAL', message: 'x', request_id: 'r', details: [] } } });
    await page.getByRole('button', { name: t.loadMore }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(t.moreError);
    await expect(table(page, locale).getByRole('row')).toHaveCount(26);
    await page.getByRole('button', { name: t.loadMore }).click();
    await expect(table(page, locale).getByRole('row')).toHaveCount(33);
    expect(backend.callsTo('GET', '/me/properties').map((call) => new URLSearchParams(call.query).get('cursor'))).toEqual([null, '25', '25']);
  });

  test(`/${locale}/workspace/listings/[id]: an expired listing renews in its window, with its new expiry`, async ({ page }) => {
    await open(page, locale, `/workspace/listings/${IDS.expired}`);
    await page.getByRole('button', { name: t.renew }).click();
    await page.getByRole('dialog').getByRole('button', { name: t.renew }).click();
    await expect(page.getByRole('status').filter({ hasText: t.renewed })).toBeVisible();
    const posts = backend.callsTo('POST', `/properties/${IDS.expired}/renew`);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.idempotencyKey).toMatch(UUID);
    // Renewed and live again: no second renew is offered.
    await expect(page.getByRole('button', { name: t.renew })).toHaveCount(0);
  });

  test(`/${locale}/workspace/listings/[id]: ILLEGAL_TRANSITION on mark as says so and reads the listing again`, async ({ page }) => {
    backend.queue('POST /properties/{id}/status', {
      status: 409,
      body: { error: { code: 'ILLEGAL_TRANSITION', message: 'x', request_id: 'r', details: [{ field: 'status', code: 'LISTING_NOT_EDITABLE' }] } },
    });
    await open(page, locale, `/workspace/listings/${IDS.liveRent}`);
    await page.getByRole('button', { name: t.markAs }).click();
    await page.getByRole('dialog').getByRole('radio', { name: t.withdrawn }).check();
    await page.getByRole('dialog').getByRole('button', { name: t.confirm }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(t.notEditable);
    await expect.poll(() => backend.callsTo('GET', `/properties/${IDS.liveRent}`).length).toBe(2);
  });

  test(`/${locale}/workspace/listings/[id]: needs changes shows the reason label and resubmits once`, async ({ page }) => {
    await open(page, locale, `/workspace/listings/${IDS.needsChanges}`);
    await expect(page.getByText(t.photosMismatch)).toBeVisible();
    await page.getByRole('button', { name: t.resubmit }).click();
    await expect(page.getByRole('status').filter({ hasText: t.backInReview })).toBeVisible();
    const posts = backend.callsTo('POST', `/properties/${IDS.needsChanges}/resubmit`);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.body).toEqual({ document_ids: [], version: 3 });
    expect(posts[0]!.idempotencyKey).toMatch(UUID);
    await expect(page.getByText(t.inReviewNote)).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
  });

  test(`/${locale}/workspace/listings/[id]: refused shows the reason and no actions; an Aqarati Broker sale asks for the price`, async ({ page }) => {
    await open(page, locale, `/workspace/listings/${IDS.refused}`);
    await expect(page.getByText(t.duplicate)).toBeVisible();
    await expect(page.getByRole('button', { name: t.markAs })).toHaveCount(0);
    await expect(page.getByRole('button', { name: t.renew })).toHaveCount(0);
    await expect(page).toHaveScreenshot(`manage-refused-${locale}.png`, { fullPage: true });

    await page.goto(`/${locale}/workspace/listings/${IDS.broker}`);
    await page.getByRole('button', { name: t.markAs }).click();
    const dialog = page.getByRole('dialog');
    // As the app: nothing is chosen first; Sold asks for the agreed price and Confirm waits for a valid one.
    await expect(dialog.getByLabel(t.salePrice)).toHaveCount(0);
    await dialog.getByRole('radio', { name: t.sold }).check();
    await expect(dialog.getByLabel(t.salePrice)).toBeVisible();
    await expect(dialog.getByRole('button', { name: t.confirm })).toBeDisabled();
    await dialog.getByLabel(t.salePrice).fill('180000');
    await expect(dialog.getByRole('button', { name: t.confirm })).toBeEnabled();
    await dialog.getByRole('radio', { name: t.withdrawn }).check();
    await expect(dialog.getByLabel(t.salePrice)).toHaveCount(0);
  });

  test(`/${locale}/workspace/listings/[id]: a listing that is not the caller's is not available`, async ({ page }) => {
    await open(page, locale, `/workspace/listings/${IDS.missing}`);
    await expect(page.getByRole('heading', { level: 1, name: t.notAvailable })).toBeVisible();
  });

  test(`/${locale}/workspace/listings/[id]/availability: the week in Muscat time, add and remove times, viewing requests`, async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-05T08:00:00Z') });
    await open(page, locale, `/workspace/listings/${IDS.liveChange}`);
    await page.getByRole('link', { name: t.availability }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/workspace/listings/${IDS.liveChange}/availability$`));
    await expect(page.getByRole('heading', { level: 1, name: t.times })).toBeVisible();
    // Today is Saturday 5 December in Muscat: its week starts on Sunday 29 November.
    const first = new URLSearchParams(backend.callsTo('GET', `/properties/${IDS.liveChange}/availability`)[0]!.query);
    expect([first.get('from'), first.get('to')]).toEqual(['2026-11-28T20:00:00.000Z', '2026-12-05T20:00:00.000Z']);
    // A free time that has already started is history, as in the app: shown, but it cannot be removed.
    const thisWeek = page.getByRole('list', { name: t.thisWeek });
    await expect(thisWeek.getByText(t.free)).toHaveCount(2);
    // Only the time at 12:05 today can still be removed; once it starts, with the page still open, it cannot.
    await expect(thisWeek.getByRole('button')).toHaveCount(1);
    await page.clock.runFor(6 * 60_000);
    await expect(thisWeek.getByRole('button')).toHaveCount(0);

    await page.getByRole('button', { name: t.nextWeek }).click();
    await expect(page.getByRole('heading', { name: t.weekRange })).toBeVisible();
    const week = page.getByRole('list', { name: t.weekRange });
    await expect(week.getByText(t.free)).toHaveCount(1);
    await expect(week.getByText(t.booked)).toHaveCount(1);
    // Only a free time can be removed.
    await expect(week.getByRole('button', { name: /^Remove|^إزالة/ })).toHaveCount(1);

    const requests = page.getByRole('region', { name: t.requests });
    await expect(requests.getByRole('link')).toHaveCount(1);
    await expect(requests.getByRole('link')).toHaveAttribute('href', `/${locale}/viewings/${IDS.viewing}`);
    await expect(requests).toContainText(t.buyer);
    expect(new URLSearchParams(backend.callsTo('GET', '/me/viewings')[0]!.query).get('role')).toBe('host');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`availability-${locale}.png`, { fullPage: true });

    // Add two back-to-back times on Wednesday 9 December from 9:00 Muscat time.
    await page.getByRole('button', { name: t.add }).click();
    const form = page.getByRole('dialog', { name: t.add });
    await form.getByLabel(t.day).fill('2026-12-09');
    await form.getByLabel(t.start).fill('09:00');
    await form.getByLabel(t.length).selectOption('30');
    await form.getByLabel(t.inRow).fill('2');
    await form.getByRole('button', { name: t.add }).click();
    await expect(page.getByRole('status').filter({ hasText: t.added })).toBeVisible();
    const [post] = backend.callsTo('POST', `/properties/${IDS.liveChange}/availability`);
    expect(post!.body).toEqual({
      slots: [
        { starts_at: '2026-12-09T05:00:00.000Z', ends_at: '2026-12-09T05:30:00.000Z' },
        { starts_at: '2026-12-09T05:30:00.000Z', ends_at: '2026-12-09T06:00:00.000Z' },
      ],
    });
    expect(post!.idempotencyKey).toMatch(UUID);
    await expect(week.getByText(t.free)).toHaveCount(3);

    // Remove the free time on Monday.
    await week.getByRole('button', { name: t.removeFree }).click();
    await page.getByRole('dialog').getByRole('button', { name: t.removeTime }).click();
    await expect(page.getByRole('status').filter({ hasText: t.removed })).toBeVisible();
    expect(backend.callsTo('DELETE', `/properties/${IDS.liveChange}/availability/${IDS.slotFree}`)).toHaveLength(1);
    await expect(week.getByText(t.free)).toHaveCount(2);
  });

  test(`/${locale}/workspace/listings/[id]: an id that is not a listing id shows the not-found page, never stored`, async ({ page }) => {
    // The signed-in pages render inside the session gate, so the answer is 200 with the not-found page; the API is
    // never asked for it.
    await open(page, locale, '/workspace/listings/not-a-uuid');
    await expect(page.getByRole('heading', { level: 1, name: t.notFound })).toBeVisible();
    expect(backend.callsTo('GET', /^\/properties\//)).toHaveLength(0);
  });

  test(`/${locale}/workspace: ROLE_NOT_APPROVED from the API opens the verification status`, async ({ page }) => {
    backend.roleNotApproved = true;
    await open(page, locale, '/workspace/listings', '/verification');
    await expect(page).toHaveURL(new RegExp(`/${locale}/verification$`));
  });
}
