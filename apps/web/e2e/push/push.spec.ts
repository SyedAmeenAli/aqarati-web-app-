import AxeBuilder from '@axe-core/playwright';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { NOTIFICATIONS } from '../account/fake-account';
import { USER } from '../session/fake-backend';
import { FAKE_FCM_TOKEN, PUSH_URL, PushBackend } from './fake-push';

// Web push opt-in (T329) against the push server (playwright.config.ts), with Firebase, FCM and the API answered in
// the browser (fake-push.ts). Pushes are delivered to the real service worker through the DevTools protocol.
// Synthetic data only.

test.skip(!!process.env.E2E_BASE_URL, 'needs the local server with the push settings');
// The full Chromium build: the headless shell grants no notification permission to service workers.
test.use({ baseURL: PUSH_URL, channel: 'chromium' });

type Locale = 'en' | 'ar';
const T = {
  en: { email: 'Email', password: 'Password', signIn: 'Sign in', notifyMe: 'Notify me', on: 'Notifications are on in this browser.', denied: 'Notifications are blocked for this site', title: 'Browser notifications' },
  ar: { email: 'البريد الإلكتروني', password: 'كلمة المرور', signIn: 'تسجيل الدخول', notifyMe: 'نبّهني', on: 'الإشعارات مفعّلة في هذا المتصفح.', denied: 'الإشعارات محظورة لهذا الموقع', title: 'إشعارات المتصفح' },
};
const LINK_PATH = '/en/notifications';

let backend: PushBackend;

async function setup(context: BrowserContext, origin: string, options: { grant?: boolean; answer?: 'denied' } = {}) {
  backend = new PushBackend(origin);
  await backend.install(context, { answer: options.answer });
  if (options.grant) await context.grantPermissions(['notifications'], { origin });
}

async function open(page: Page, locale: Locale, path: string) {
  const t = T[locale];
  await page.goto(`/${locale}${path}`);
  await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in\\?next=`));
  await page.getByLabel(t.email).fill(USER.email);
  await page.getByLabel(t.password, { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: t.signIn }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}${path}$`));
}

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

const prompts = (page: Page) => page.evaluate(() => (window as unknown as { __pushPrompts: number }).__pushPrompts);
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations);

/** The worker's own globals, seen from a test (the e2e files are typed for pages). */
type Shown = { title: string; options: { body?: string; data?: { link?: string } } };
type WorkerScope = {
  registration: { showNotification(title: string, options: Shown['options']): Promise<void> };
  clients: { openWindow(url: string): Promise<unknown> };
  openNotification(notification: unknown): Promise<unknown>;
  __shown: Shown[];
  __opened: string[];
};

/** Delivers an FCM web push payload (T311's shape) to the site's service worker. */
async function deliverPush(page: Page, origin: string, payload: unknown) {
  const cdp = await page.context().newCDPSession(page);
  const ids: string[] = [];
  cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
    for (const registration of registrations) if (registration.scopeURL === `${origin}/` && !registration.isDeleted) ids.push(registration.registrationId);
  });
  await cdp.send('ServiceWorker.enable');
  await expect.poll(() => ids.length).toBeGreaterThan(0);
  await cdp.send('ServiceWorker.deliverPushMessage', { origin, registrationId: ids[0]!, data: JSON.stringify(payload) });
  await cdp.detach();
}

const payload = (origin: string, link = `${origin}${LINK_PATH}`) => ({
  notification: { title: 'Viewing confirmed', body: 'Your viewing of Sample villa 1 is confirmed.' },
  data: { reference: '0192a1b2-c3d4-7e5f-8a6b-000000007599' },
  fcmOptions: { link },
});

test('a first visit never shows the browser prompt and registers nothing', async ({ page, context, baseURL }) => {
  await setup(context, new URL(baseURL!).origin);
  await open(page, 'en', '/notifications');
  await expect(page.getByRole('button', { name: T.en.notifyMe })).toBeVisible();
  await page.goto('/en/account');
  await expect(page.getByRole('button', { name: T.en.notifyMe })).toBeVisible();
  expect(await prompts(page)).toBe(0);
  expect(backend.devices).toEqual([]);
  expect(backend.fcm('POST')).toEqual([]);
});

test('"Notify me", allowed: the browser is registered as a web device, without CSP violations', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await setup(context, origin, { grant: true });
  await open(page, 'en', '/notifications');
  await page.getByRole('button', { name: T.en.notifyMe }).click();
  await expect(page.getByText(T.en.on)).toBeVisible();
  expect(backend.devices).toEqual([{ fcm_token: FAKE_FCM_TOKEN, platform: 'web' }]);
  const worker = context.serviceWorkers().find((sw) => sw.url() === `${origin}/firebase-messaging-sw.js`);
  expect(worker, 'service worker registered at the site root').toBeTruthy();
  expect(await violations(page)).toEqual([]);

  // A reload with the same token calls no API again.
  await page.reload();
  await expect(page.getByText(T.en.on)).toBeVisible();
  expect(backend.devices).toHaveLength(1);
});

test('"Notify me", denied: a message, no API call, and no second prompt', async ({ page, context, baseURL }) => {
  await setup(context, new URL(baseURL!).origin, { answer: 'denied' });
  await open(page, 'en', '/notifications');
  await page.getByRole('button', { name: T.en.notifyMe }).click();
  await expect(page.getByText(T.en.denied)).toBeVisible();
  await expect(page.getByRole('button', { name: T.en.notifyMe })).toHaveCount(0);
  expect(await prompts(page)).toBe(1);
  expect(backend.devices).toEqual([]);
  expect(backend.fcm('POST')).toEqual([]);
});

test('a push with the site closed shows a notification whose click opens the linked page', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await setup(context, origin, { grant: true });
  await open(page, 'en', '/notifications');
  await page.getByRole('button', { name: T.en.notifyMe }).click();
  await expect(page.getByText(T.en.on)).toBeVisible();
  const worker = context.serviceWorkers().find((sw) => sw.url() === `${origin}/firebase-messaging-sw.js`)!;
  // Headless Chromium keeps no list of shown notifications and opens windows only from a real click on one: the
  // worker's showNotification and openWindow are observed (and still called / recorded) instead.
  await worker.evaluate(() => {
    const scope = self as unknown as WorkerScope;
    const show = scope.registration.showNotification.bind(scope.registration);
    scope.__shown = [];
    scope.__opened = [];
    scope.registration.showNotification = (title, options) => (scope.__shown.push({ title, options }), show(title, options));
    scope.clients.openWindow = async (url) => void scope.__opened.push(url);
  });

  // The site is closed: only a blank tab is left (it carries the DevTools session).
  const blank = await context.newPage();
  await page.close();
  await deliverPush(blank, origin, payload(origin));
  await expect
    .poll(() => worker.evaluate(() => (self as unknown as WorkerScope).__shown.map((n) => ({ title: n.title, body: n.options.body, link: n.options.data?.link }))))
    .toEqual([{ title: 'Viewing confirmed', body: 'Your viewing of Sample villa 1 is confirmed.', link: `${origin}${LINK_PATH}` }]);

  // The shipped click handler, on that notification: no tab of the site is open, so it opens the linked page.
  const opened = await worker.evaluate(async () => {
    const scope = self as unknown as WorkerScope;
    await scope.openNotification({ data: scope.__shown[0]!.options.data });
    return scope.__opened;
  });
  expect(opened).toEqual([`${origin}${LINK_PATH}`]);
  const response = await blank.goto(opened[0]!);
  expect(response?.status()).toBe(200);
  await expect(blank).toHaveURL(new RegExp(`/en/sign-in\\?next=${encodeURIComponent(LINK_PATH)}$`));
});

test('a push while the site is open shows a toast and refreshes the unread count', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await setup(context, origin, { grant: true });
  await open(page, 'en', '/notifications');
  await page.getByRole('button', { name: T.en.notifyMe }).click();
  await expect(page.getByText(T.en.on)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Notifications, 2 unread' })).toBeVisible();

  backend.notifications.unshift({ ...NOTIFICATIONS()[0]!, id: '0192a1b2-c3d4-7e5f-8a6b-000000007599' });
  await deliverPush(page, origin, payload(origin, 'https://evil.example.test/phish'));
  const toast = page.getByRole('status').filter({ hasText: 'Viewing confirmed' });
  await expect(toast).toBeVisible();
  await expect(toast.getByRole('link')).toHaveAttribute('href', `${origin}/notifications`);
  await expect(page.getByRole('link', { name: 'Notifications, 3 unread' })).toBeVisible();
  expect(await violations(page)).toEqual([]);
});

test('a push while a public page is visible still shows a notification', async ({ page, context, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await setup(context, origin, { grant: true });
  await open(page, 'en', '/notifications');
  await page.getByRole('button', { name: T.en.notifyMe }).click();
  await expect(page.getByText(T.en.on)).toBeVisible();
  const worker = context.serviceWorkers().find((sw) => sw.url() === `${origin}/firebase-messaging-sw.js`)!;
  await worker.evaluate(() => {
    const scope = self as unknown as WorkerScope;
    const show = scope.registration.showNotification.bind(scope.registration);
    scope.__shown = [];
    scope.registration.showNotification = (title, options) => (scope.__shown.push({ title, options }), show(title, options));
  });

  // The landing page has no session listener: the worker gets no confirmation and shows the notification itself.
  await page.goto('/en');
  expect(await page.evaluate(() => document.visibilityState)).toBe('visible');
  await deliverPush(page, origin, payload(origin));
  await expect
    .poll(() => worker.evaluate(() => (self as unknown as WorkerScope).__shown.map((n) => ({ title: n.title, link: n.options.data?.link }))))
    .toEqual([{ title: 'Viewing confirmed', link: `${origin}${LINK_PATH}` }]);
  expect(await violations(page)).toEqual([]);
});

test('signing out deletes the token in this browser', async ({ page, context, baseURL }) => {
  await setup(context, new URL(baseURL!).origin, { grant: true });
  await open(page, 'en', '/account');
  await page.getByRole('button', { name: T.en.notifyMe }).click();
  await expect(page.getByText(T.en.on)).toBeVisible();
  expect(backend.fcm('DELETE')).toEqual([]);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect.poll(() => backend.fcm('DELETE').length).toBe(1);
  // The browser keeps no marker of the registration, and no token in localStorage (ADR-037).
  const marker = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('aqarati-push', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('marker');
        open.onsuccess = () => {
          const get = open.result.transaction('marker').objectStore('marker').get('current');
          get.onsuccess = () => resolve(get.result ?? null);
        };
      }),
  );
  expect(marker).toBeNull();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

for (const locale of ['en', 'ar'] as const) {
  test(`the control in ${locale}: screenshot and axe`, async ({ page, context, baseURL }) => {
    await setup(context, new URL(baseURL!).origin);
    await open(page, locale, '/account');
    const control = page.getByRole('region', { name: T[locale].title });
    await expect(control.getByRole('button', { name: T[locale].notifyMe })).toBeVisible();
    await expect(control).toHaveScreenshot(`push-control-${locale}.png`);
    expect(await seriousAxe(page)).toEqual([]);
  });
}
