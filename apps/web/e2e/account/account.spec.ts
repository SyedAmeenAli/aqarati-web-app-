import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { USER } from '../session/fake-backend';
import { AccountBackend, BOOKING_ID, ENGAGEMENT_ID, LISTING_ID, NOTIFICATION_IDS, REVIEW_ID, VIEWING_IDS } from './fake-account';

/**
 * A full-page screenshot without the "Notify me" section, which shows only on a server with the web push settings
 * (staging has them, the local server does not); e2e/push covers it. Hidden through element.style: the page's CSP
 * refuses the <style> tag that the stylePath option would add.
 */
async function screenshotWithoutPush(page: Page, name: string) {
  const push = page.locator('.push-control');
  await push.evaluateAll((sections) => sections.forEach((section) => ((section as HTMLElement).style.display = 'none')));
  await expect(page).toHaveScreenshot(name, { fullPage: true });
  await push.evaluateAll((sections) => sections.forEach((section) => ((section as HTMLElement).style.display = '')));
}

// Home, activity, notifications and the account against the stand-ins for Firebase and the API (fake-account.ts),
// in English and Arabic, with axe and screenshots. Synthetic data only.

const T = {
  en: {
    email: 'Email',
    password: 'Password',
    signIn: 'Sign in',
    keep: 'Keep me signed in on this device',
    welcome: 'Welcome to Aqarati',
    hello: 'Hello, Sample',
    services: 'Services',
    shortcuts: ['Properties', 'Development & Building', 'Maintenance Services', 'Loan Calculator'],
    business: 'Your business',
    workspace: 'Open your workspace',
    newListings: 'New listings',
    bell: 'Notifications',
    bellUnread: 'Notifications, 2 unread',
    activity: 'Activity',
    tabs: ['Viewings', 'Bookings', 'Engagements', 'Reviews'],
    requested: 'Requested',
    loadMore: 'Load more',
    notifications: 'Notifications',
    unread: 'Unread',
    preferences: 'Notification preferences',
    promotionsEmail: 'Promotions by Email',
    saved: 'Saved.',
    account: 'Your account',
    editName: 'Edit your name',
    firstName: 'First name',
    save: 'Save',
    logOutAll: 'Log out of all devices',
    revoked: 'You were signed out on all devices. Sign in again to continue.',
    deleteAccount: 'Delete account',
    deleteTitle: 'Delete your account',
    continue: 'Continue',
    confirmIt: "Confirm it's you",
    confirm: 'Confirm',
    wrongPassword: 'The password is incorrect.',
    word: 'DELETE',
    confirmation: 'Confirmation',
    deleteMine: 'Delete my account',
    closed: 'Your account is closed',
    erasedOn: '3 January 2027',
    signedOut: 'You have signed out.',
    otherLanguage: 'العربية',
    changePhone: 'Change your number',
    change: 'Change',
    phone: 'Mobile number',
    sendCode: 'Send code',
    code: 'Verification code',
    verify: 'Verify & continue',
    phoneChanged: 'Your number is changed.',
    stillThere: 'Still there?',
    staySignedIn: 'Stay signed in',
    idle: 'You were signed out after a time without activity.',
  },
  ar: {
    email: 'البريد الإلكتروني',
    password: 'كلمة المرور',
    signIn: 'تسجيل الدخول',
    keep: 'إبقائي مسجّلاً على هذا الجهاز',
    welcome: 'مرحبًا بك في عقاراتي',
    hello: 'أهلًا، Sample',
    services: 'الخدمات',
    shortcuts: ['العقارات', 'التطوير والبناء', 'خدمات الصيانة', 'حاسبة التمويل'],
    business: 'عملك',
    workspace: 'افتح مساحة عملك',
    newListings: 'أحدث الإعلانات',
    bell: 'الإشعارات',
    bellUnread: 'الإشعارات، ٢ غير مقروء',
    activity: 'النشاط',
    tabs: ['المعاينات', 'الحجوزات', 'الارتباطات', 'التقييمات'],
    requested: 'مطلوبة',
    loadMore: 'تحميل المزيد',
    notifications: 'الإشعارات',
    unread: 'غير مقروء',
    preferences: 'تفضيلات الإشعارات',
    promotionsEmail: 'العروض عبر البريد الإلكتروني',
    saved: 'تم الحفظ.',
    account: 'حسابك',
    editName: 'تعديل الاسم',
    firstName: 'الاسم الأول',
    save: 'حفظ',
    logOutAll: 'تسجيل الخروج من جميع الأجهزة',
    revoked: 'تم تسجيل خروجك من جميع الأجهزة. سجّل الدخول مرة أخرى للمتابعة.',
    deleteAccount: 'حذف الحساب',
    deleteTitle: 'حذف حسابك',
    continue: 'متابعة',
    confirmIt: 'تأكيد هويتك',
    confirm: 'تأكيد',
    wrongPassword: 'كلمة المرور غير صحيحة.',
    word: 'حذف',
    confirmation: 'التأكيد',
    deleteMine: 'حذف حسابي',
    closed: 'تم إغلاق حسابك',
    erasedOn: '٣ يناير ٢٠٢٧',
    signedOut: 'تم تسجيل خروجك.',
    otherLanguage: 'English',
    changePhone: 'تغيير رقم الهاتف',
    change: 'تغيير',
    phone: 'رقم الجوال',
    sendCode: 'إرسال الرمز',
    code: 'رمز التحقق',
    verify: 'تحقق وتابع',
    phoneChanged: 'تم تغيير رقمك.',
    stillThere: 'هل ما زلت هنا؟',
    staySignedIn: 'البقاء مسجّلاً',
    idle: 'تم تسجيل خروجك بعد فترة دون نشاط.',
  },
} as const;

type Locale = keyof typeof T;
const MINUTE = 60_000;

let backend: AccountBackend;

test.beforeEach(async ({ context, baseURL }) => {
  backend = new AccountBackend(new URL(baseURL!).origin);
  await backend.install(context);
});

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

/** Opens a session page: the guard sends the visitor to sign in first, then back. */
async function open(page: Page, locale: Locale, path: string, { keep = false } = {}) {
  const t = T[locale];
  const response = await page.goto(`/${locale}${path}`);
  expect(response?.status()).toBe(200);
  expect(response!.headers()['cache-control']).toMatch(/private.*no-store|no-store.*private/);
  await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=`));
  await page.getByLabel(t.email).fill(USER.email);
  await page.getByLabel(t.password, { exact: true }).fill(USER.password);
  if (keep) await page.getByLabel(t.keep).check();
  await page.getByRole('button', { name: t.signIn }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}${path.replace(/[?]/g, '\\?')}$`));
}

const drafts = (page: Page) =>
  page.evaluate(async () => (await indexedDB.databases()).map((db) => db.name).filter((name) => name === 'aqarati-drafts'));

const seedDraftsDatabase = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const request = indexedDB.open('aqarati-drafts');
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
      }),
  );

for (const locale of ['en', 'ar'] as const) {
  const t = T[locale];

  test(`/${locale}/home: a buyer sees the buyer zones and the new listings`, async ({ page }) => {
    await open(page, locale, '/home');
    await expect(page.getByRole('heading', { level: 1, name: t.welcome })).toBeVisible();
    await expect(page.getByText(t.hello)).toBeVisible();
    const services = page.getByRole('region', { name: t.services });
    for (const name of t.shortcuts) await expect(services.getByRole('link', { name })).toBeVisible();
    await expect(services.getByRole('link', { name: t.shortcuts[0] })).toHaveAttribute('href', `/${locale}/properties`);
    await expect(services.getByRole('link', { name: t.shortcuts[3] })).toHaveAttribute('href', `/${locale}/loan-calculator`);
    await expect(page.getByRole('region', { name: t.business })).toHaveCount(0);
    const listings = page.getByRole('region', { name: t.newListings });
    await expect(listings.getByRole('article')).toHaveCount(2);
    await expect(page.getByRole('link', { name: t.bellUnread })).toHaveAttribute('href', `/${locale}/notifications`);
    expect(backend.callsTo('GET', '/properties')[0]!.query).toContain('sort=newest');
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`home-buyer-${locale}.png`, { fullPage: true });
  });

  test(`/${locale}/home: an agent also sees the business zone with the workspace`, async ({ page }) => {
    backend.role = 'agent';
    await open(page, locale, '/home');
    const business = page.getByRole('region', { name: t.business });
    await expect(business).toBeVisible();
    await expect(business.getByRole('link', { name: t.workspace })).toHaveAttribute('href', `/${locale}/workspace`);
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`home-agent-${locale}.png`, { fullPage: true });
  });

  test(`/${locale}/activity: four tabs, rows to their detail routes, load more`, async ({ page }) => {
    await open(page, locale, '/activity');
    await expect(page.getByRole('heading', { level: 1, name: t.activity })).toBeVisible();
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveText([...t.tabs]);
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    const panel = page.getByRole('tabpanel');
    await expect(panel.getByRole('listitem')).toHaveCount(25);
    await expect(panel.getByRole('link').first()).toHaveAttribute('href', `/${locale}/viewings/${VIEWING_IDS[0]}`);
    await expect(panel.getByText(t.requested).first()).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`activity-viewings-${locale}.png`, { fullPage: true });
    await panel.getByRole('button', { name: t.loadMore }).click();
    await expect(panel.getByRole('listitem')).toHaveCount(27);
    await expect(panel.getByRole('button', { name: t.loadMore })).toHaveCount(0);
    expect(backend.callsTo('GET', '/me/viewings').map((call) => new URLSearchParams(call.query).get('cursor'))).toEqual([null, '25']);

    for (const [index, path, id] of [
      [1, '/me/bookings', BOOKING_ID],
      [2, '/me/engagements', ENGAGEMENT_ID],
      [3, '/me/reviews', REVIEW_ID],
    ] as const) {
      await tabs.nth(index).click();
      await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
      await expect(page).toHaveURL(new RegExp(`\\?tab=${['', 'bookings', 'engagements', 'reviews'][index]}$`));
      await expect(page.getByRole('tabpanel').getByRole('link').first()).toHaveAttribute('href', `/${locale}/${path.split('/')[2]}/${id}`);
    }
    expect(backend.callsTo('GET', '/me/viewings')[0]!.query).toContain('role=requester');
    expect(backend.callsTo('GET', '/me/bookings')[0]!.query).toContain('as=requester');
    expect(backend.callsTo('GET', '/me/engagements')[0]!.query).toContain('as=client');
    // Keyboard: the arrow keys move between the tabs.
    await tabs.nth(3).focus();
    await page.keyboard.press(locale === 'ar' ? 'ArrowLeft' : 'ArrowRight');
    await expect(tabs.first()).toBeFocused();
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  });

  test(`/${locale}/notifications: opening one marks it read and goes to its route; preferences save`, async ({ page }) => {
    backend.role = 'agent';
    await open(page, locale, '/notifications');
    await expect(page.getByRole('heading', { level: 1, name: t.notifications })).toBeVisible();
    await expect(page.getByRole('link', { name: t.bellUnread })).toBeVisible();
    const list = page.getByRole('list', { name: t.notifications });
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await expect(list.getByText(t.unread, { exact: true })).toHaveCount(2);
    expect(await seriousAxe(page)).toEqual([]);
    await screenshotWithoutPush(page, `notifications-${locale}.png`);

    // Preferences: the six choices of the app (updates and promotions, by push, email and SMS).
    const preferences = page.getByRole('region', { name: t.preferences });
    await expect(preferences.getByRole('checkbox')).toHaveCount(6);
    await preferences.getByRole('checkbox', { name: t.promotionsEmail }).check();
    await expect(preferences.getByRole('status')).toHaveText(t.saved);
    expect(backend.callsTo('PATCH', '/me/notification-preferences')[0]!.body).toEqual({ items: [{ category: 'promotions', channel: 'email', enabled: true }] });

    // A listing notification whose listing is hidden: the route opens, its page shows what the API says.
    await list.getByRole('link', { name: /Listing hidden/ }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/workspace/listings/${LISTING_ID}$`));
    expect(backend.callsTo('POST', `/notifications/${NOTIFICATION_IDS.hiddenListing}/read`)).toHaveLength(1);
    await page.goBack();
    await expect(page.getByRole('link', { name: T[locale].bell, exact: false })).toBeVisible();
    await page.getByRole('list', { name: t.notifications }).getByRole('link', { name: /Viewing confirmed/ }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/viewings/${VIEWING_IDS[0]}$`));
    expect(backend.callsTo('POST', `/notifications/${NOTIFICATION_IDS.viewing}/read`)).toHaveLength(1);
    // A read notification is not marked again.
    expect(backend.callsTo('POST', /\/read$/)).toHaveLength(2);
  });

  test(`/${locale}/account: profile edit and the account screenshot`, async ({ page }) => {
    await open(page, locale, '/account');
    await expect(page.getByRole('heading', { level: 1, name: t.account })).toBeVisible();
    await expect(page.locator('.account-name')).toHaveText('Sample Buyer');
    expect(await seriousAxe(page)).toEqual([]);
    await screenshotWithoutPush(page, `account-${locale}.png`);
    await page.getByRole('button', { name: t.editName }).click();
    await page.getByLabel(t.firstName).fill('Samira');
    await page.getByRole('button', { name: t.save }).click();
    await expect(page.locator('.account-name')).toHaveText('Samira Buyer');
    expect(backend.callsTo('PATCH', '/me')[0]!.body).toEqual({ first_name: 'Samira' });
  });

  test(`/${locale}/account: the language switch changes the URL and the profile's language`, async ({ page }) => {
    await open(page, locale, '/account');
    await page.getByRole('button', { name: t.otherLanguage }).click();
    const other = locale === 'en' ? 'ar' : 'en';
    await expect(page).toHaveURL(new RegExp(`/${other}/account$`));
    await expect(page.locator('html')).toHaveAttribute('lang', other);
    expect(backend.callsTo('PATCH', '/me').map((call) => call.body)).toEqual([{ preferred_locale: other }]);
  });

  test(`/${locale}/account/phone: a new number with the code, as the app`, async ({ page }) => {
    await open(page, locale, '/account');
    await page.getByRole('link', { name: t.change }).click();
    await expect(page.getByRole('heading', { level: 1, name: t.changePhone })).toBeVisible();
    await page.getByLabel(t.phone).fill('91234567');
    await page.getByRole('button', { name: t.sendCode }).click();
    await expect(page.getByLabel(t.code)).toBeVisible();
    // The code field shows as the form opens; the start call follows it, so wait for the call before reading it.
    await expect.poll(() => backend.callsTo('POST', '/auth/verify-phone/start').length).toBe(1);
    expect(backend.callsTo('POST', '/auth/verify-phone/start')[0]!.body).toEqual({ channel: 'whatsapp', phone: '+96891234567' });
    await page.getByLabel(t.code).fill('246810');
    await page.getByRole('button', { name: t.verify }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/account\\?notice=phone-changed$`));
    await expect(page.getByRole('status').filter({ hasText: t.phoneChanged })).toBeVisible();
    expect(backend.phone).toBe('+96891234567');
  });

  test(`/${locale}/account: log out of all devices signs out the other browser too (SESSION_REVOKED)`, async ({ page, browser, baseURL }) => {
    // The second device: its own context, without the quiet-network fixture (a few page loads only).
    const other: BrowserContext = await browser.newContext({ baseURL });
    await backend.install(other);
    const second = await other.newPage();
    await open(second, locale, '/home');
    await open(page, locale, '/account');

    await page.getByRole('button', { name: t.logOutAll }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: t.logOutAll }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in`));
    await expect(page.getByRole('status')).toHaveText(t.revoked);
    expect(backend.callsTo('POST', '/auth/log-out-all')).toHaveLength(1);

    await second.reload();
    await expect(second).toHaveURL(new RegExp(`/${locale}/sign-in`));
    await expect(second.getByRole('status')).toHaveText(t.revoked);
    const left = await second.evaluate(() => Object.keys(sessionStorage).join(' '));
    expect(left).not.toContain('firebase:authUser');
    await other.close();
  });

  test(`/${locale}/account/delete: a wrong password deletes nothing; then re-authentication and the grace screen`, async ({ page }) => {
    await open(page, locale, '/account');
    await page.getByRole('link', { name: t.deleteAccount }).click();
    await expect(page.getByRole('heading', { level: 1, name: t.deleteTitle })).toBeVisible();
    await page.getByRole('button', { name: t.continue }).click();
    await expect(page.getByRole('heading', { name: t.confirmIt })).toBeVisible();

    await page.getByLabel(t.password, { exact: true }).fill('not-the-password');
    await page.getByRole('button', { name: t.confirm }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(t.wrongPassword);
    await expect(page.getByLabel(t.password, { exact: true })).toHaveValue('');
    expect(backend.callsTo('DELETE', '/me')).toHaveLength(0);
    expect(backend.deleted).toBe(false);

    await page.getByLabel(t.password, { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: t.confirm }).click();
    const button = page.getByRole('button', { name: t.deleteMine });
    await expect(button).toBeDisabled();
    await page.getByLabel(t.confirmation).fill(t.word);
    await button.click();
    // Signed out at once (no session left on the device), with the grace notice and the erase date.
    await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in`));
    const notice = page.getByRole('status');
    await expect(notice).toContainText(t.closed);
    await expect(notice).toContainText(t.erasedOn);
    expect(backend.callsTo('DELETE', '/me')).toHaveLength(1);
    expect(backend.calls.filter((call) => call.path === '/auth/step-up')).toEqual([]);
    expect(await page.evaluate(() => Object.keys(sessionStorage).join(' '))).not.toContain('firebase:authUser');
    expect(await seriousAxe(page)).toEqual([]);
  });

  test(`/${locale}: idle for the whole period with "keep me signed in" off: warned, then signed out, drafts cleared`, async ({ page }) => {
    await page.clock.install();
    await open(page, locale, '/home');
    await seedDraftsDatabase(page);
    expect(await drafts(page)).toEqual(['aqarati-drafts']);
    await page.clock.runFor(29 * MINUTE);
    const warning = page.getByRole('alertdialog', { name: t.stillThere });
    await expect(warning).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await page.clock.runFor(MINUTE);
    await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in`));
    await expect(page.getByRole('status')).toHaveText(t.idle);
    await expect.poll(() => drafts(page)).toEqual([]);
    expect(await page.evaluate(() => Object.keys(sessionStorage).join(' '))).not.toContain('firebase:authUser');
  });
}

test('idle: "stay signed in" keeps the session and starts the period again', async ({ page }) => {
  await page.clock.install();
  await open(page, 'en', '/home');
  await page.clock.runFor(29.5 * MINUTE);
  await page.getByRole('alertdialog').getByRole('button', { name: T.en.staySignedIn }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.clock.runFor(20 * MINUTE);
  await expect(page).toHaveURL(/\/en\/home$/);
});

test('idle: no sign-out with "keep me signed in" on', async ({ page }) => {
  await page.clock.install();
  await open(page, 'en', '/home', { keep: true });
  await page.clock.runFor(45 * MINUTE);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/en\/home$/);
  await expect(page.getByRole('heading', { level: 1, name: T.en.welcome })).toBeVisible();
});

test('idle: the unread count is not polled while the tab is hidden', async ({ page }) => {
  await page.clock.install();
  await open(page, 'en', '/home', { keep: true });
  await expect(page.getByRole('link', { name: T.en.bellUnread })).toBeVisible();
  const polls = () => backend.callsTo('GET', '/notifications').filter((call) => call.query.includes('unread=true')).length;
  const before = polls();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(5 * MINUTE);
  expect(polls()).toBe(before);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(MINUTE);
  await expect.poll(polls).toBeGreaterThan(before);
});
