import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { apiError, DISABLED_EMAIL, FakeBackend, LOCAL_TENANT, me, USER } from './fake-backend';

// The session pages against stand-ins for Firebase and the API (fake-backend.ts): the edge cases of the session,
// the wrapper and the guards, in English and Arabic. The live run against staging is e2e/live.

const TEXT = {
  en: { signIn: 'Sign in', email: 'Email', password: 'Password', keep: 'Keep me signed in on this device', invalid: 'Email or password is incorrect.' },
  ar: { signIn: 'تسجيل الدخول', email: 'البريد الإلكتروني', password: 'كلمة المرور', keep: 'إبقائي مسجّلاً على هذا الجهاز', invalid: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' },
} as const;

let backend: FakeBackend;

test.beforeEach(async ({ context, baseURL }) => {
  backend = new FakeBackend(new URL(baseURL!).origin);
  await backend.install(context);
});

async function signIn(page: Page, locale: 'en' | 'ar' = 'en', { password = USER.password, email = USER.email, keep = false } = {}) {
  const t = TEXT[locale];
  await page.getByLabel(t.email).fill(email);
  await page.getByLabel(t.password, { exact: true }).fill(password);
  if (keep) await page.getByLabel(t.keep).check();
  await page.getByRole('button', { name: t.signIn }).click();
}

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

for (const { locale, dir, name } of [
  { locale: 'en', dir: 'ltr', name: 'Your account' },
  { locale: 'ar', dir: 'rtl', name: 'حسابك' },
] as const) {
  test(`/${locale}: correct password → signed in, the account shows the name and roles`, async ({ page }) => {
    const response = await page.goto(`/${locale}/sign-in`);
    expect(response?.status()).toBe(200);
    expect(response?.headers()['set-cookie']).toBeUndefined();
    await expect(page.locator('html')).toHaveAttribute('dir', dir);
    await expect(page.getByRole('heading', { level: 1, name: TEXT[locale].signIn })).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);

    await signIn(page, locale);
    await expect(page).toHaveURL(new RegExp(`/${locale}/account$`));
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByText('Sample Buyer')).toBeVisible();
    // The customer tenant: exactly the configured one locally; a deployed environment's own ID otherwise.
    if (process.env.E2E_BASE_URL) expect(backend.tenant).toBeTruthy();
    else expect(backend.tenant).toBe(LOCAL_TENANT);
    expect(await seriousAxe(page)).toEqual([]);

    // Headers of every API call (architecture 125.2).
    const [call] = backend.meRequests();
    const headers = call!.headers();
    expect(headers['authorization']).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(headers['accept-language']).toBe(locale);
    expect(headers['x-client']).toMatch(/^web\/\S+$/);
    expect(headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);

    // ADR-037: no token in localStorage or a cookie; the default session lives in this tab's storage.
    const storage = await page.evaluate(() => ({
      local: Object.keys(localStorage).join(' '),
      session: Object.keys(sessionStorage).join(' '),
      cookie: document.cookie,
    }));
    expect(storage.local).toBe('');
    expect(storage.cookie).toBe('');
    expect(storage.session).toContain('firebase:authUser');
  });

  test(`/${locale}: wrong password, unknown email and a disabled account get the same generic message`, async ({ page }) => {
    await page.goto(`/${locale}/sign-in`);
    await signIn(page, locale, { password: 'wrong-password' });
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(TEXT[locale].invalid);
    await signIn(page, locale, { email: 'nobody@example.test' });
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(TEXT[locale].invalid);
    await signIn(page, locale, { email: DISABLED_EMAIL, password: 'wrong-password' });
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(TEXT[locale].invalid);
    await expect(page).toHaveURL(new RegExp(`/${locale}/sign-in$`));
    expect(backend.meRequests()).toHaveLength(0);
  });

  test(`/${locale}: a buyer on a workspace page is sent to the account with a message`, async ({ page }) => {
    await page.goto(`/${locale}/sign-in`);
    await signIn(page, locale);
    await expect(page).toHaveURL(new RegExp(`/${locale}/account$`));
    await page.goto(`/${locale}/workspace`);
    await expect(page).toHaveURL(new RegExp(`/${locale}/account\\?notice=business-only$`));
    await expect(page.getByRole('status').filter({ hasText: locale === 'en' ? 'business workspace opens' : 'مساحة العمل التجارية' })).toBeVisible();
  });
}

test('the token expires mid-session: one refresh, then the request succeeds', async ({ page }) => {
  backend.meAnswers = [apiError(401, 'TOKEN_EXPIRED'), { status: 200, body: me() }];
  await page.goto('/en/sign-in');
  await signIn(page);
  await expect(page.getByText('Sample Buyer')).toBeVisible();
  expect(backend.refreshes).toBe(1);
  const tokens = backend.meRequests().map((r) => r.headers()['authorization']);
  expect(tokens).toHaveLength(2);
  expect(tokens[1]).not.toBe(tokens[0]);
});

test('SESSION_REVOKED signs out with the message', async ({ page }) => {
  await page.goto('/en/sign-in');
  await signIn(page);
  await expect(page.getByText('Sample Buyer')).toBeVisible();
  backend.meAnswers = [apiError(401, 'SESSION_REVOKED')];
  await page.reload();
  await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Faccount$/);
  await expect(page.getByRole('status')).toHaveText('You were signed out on all devices. Sign in again to continue.');
  expect(await page.evaluate(() => Object.keys(sessionStorage).join(' '))).not.toContain('firebase:authUser');
});

test('a suspended account sees the suspension page and is signed out', async ({ page }) => {
  await page.goto('/ar/sign-in');
  await signIn(page, 'ar');
  await expect(page.getByText('Sample Buyer')).toBeVisible();
  backend.meAnswers = [apiError(403, 'ACCOUNT_SUSPENDED')];
  await page.reload();
  await expect(page).toHaveURL(/\/ar\/account-suspended$/);
  await expect(page.getByRole('heading', { level: 1, name: 'تم تقييد الوصول' })).toBeVisible();
  expect(await seriousAxe(page)).toEqual([]);
  await page.getByRole('button', { name: 'حسناً' }).click();
  await expect(page).toHaveURL(/\/ar\/sign-in$/);
  await page.goto('/ar/account');
  await expect(page).toHaveURL(/\/ar\/sign-in\?next=/);
});

test('suspended at sign-in: straight to the suspension page', async ({ page }) => {
  backend.meAnswers = [apiError(403, 'ACCOUNT_SUSPENDED')];
  await page.goto('/en/sign-in');
  await signIn(page);
  await expect(page).toHaveURL(/\/en\/account-suspended$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Access restricted' })).toBeVisible();
});

test('default persistence: closing the tab signs out', async ({ page, context }) => {
  await page.goto('/en/sign-in');
  await signIn(page);
  await expect(page.getByText('Sample Buyer')).toBeVisible();
  await page.close();
  const again = await context.newPage();
  await again.goto('/en/account');
  await expect(again).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Faccount$/);
});

test('"keep me signed in": a new tab is still signed in, from IndexedDB, never localStorage', async ({ page, context }) => {
  await page.goto('/en/sign-in');
  await signIn(page, 'en', { keep: true });
  await expect(page.getByText('Sample Buyer')).toBeVisible();
  expect(await page.evaluate(() => Object.keys(sessionStorage).join(' '))).not.toContain('firebase:authUser');
  await page.close();
  const again = await context.newPage();
  await again.goto('/en/account');
  await expect(again.getByText('Sample Buyer')).toBeVisible();
  expect(await again.evaluate(() => Object.keys(localStorage).join(' '))).toBe('');
});

test('a signed-out visitor returns to the page they asked for, and a foreign next is ignored', async ({ page }) => {
  await page.goto('/en/account');
  await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fen%2Faccount$/);
  await signIn(page);
  await expect(page).toHaveURL(/\/en\/account$/);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goto('/en/sign-in?next=https%3A%2F%2Fevil.example%2Fen%2Faccount');
  await signIn(page);
  await expect(page).toHaveURL(/\/en\/account$/);
});

test('an account waiting for its phone code is asked to finish in the app', async ({ page }) => {
  backend.meAnswers = [{ status: 200, body: me({ state: 'otp_pending' }) }];
  await page.goto('/en/sign-in');
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Finish phone verification in the app' })).toBeVisible();
  await expect(page.getByText('Sample Buyer')).toHaveCount(0);
});

test('an approved business account opens the workspace', async ({ page }) => {
  backend.meAnswers = [{ status: 200, body: me({ business: true }) }];
  await page.goto('/en/sign-in?next=%2Fen%2Fworkspace');
  await signIn(page);
  // W6: the workspace opens the agent's first destination, My listings.
  await expect(page).toHaveURL(/\/en\/workspace\/listings$/);
  await expect(page.getByRole('heading', { level: 1, name: 'My listings' })).toBeVisible();
  expect(await seriousAxe(page)).toEqual([]);
});

test('sign-out clears the session, the drafts and the tab storage', async ({ page }) => {
  await page.goto('/en/sign-in');
  await signIn(page);
  await expect(page.getByText('Sample Buyer')).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open('aqarati-drafts');
        open.onsuccess = () => {
          open.result.close();
          resolve();
        };
      }),
  );
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/en\/sign-in/);
  await expect(page.getByRole('status')).toHaveText('You have signed out.');
  const left = await page.evaluate(async () => ({
    session: Object.keys(sessionStorage).join(' '),
    databases: (await indexedDB.databases()).map((db) => db.name).join(' '),
  }));
  expect(left.session).not.toContain('firebase:authUser');
  expect(left.databases).not.toContain('aqarati-drafts');
});

test('version gate: a build below min_web_build shows the reload banner', async ({ page }) => {
  backend.minWebBuild = '9999.1.0';
  await page.goto('/en/sign-in');
  await expect(page.getByRole('status').filter({ hasText: 'A new version of Aqarati is available.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible();
});

test('version gate: no banner at or above min_web_build', async ({ page }) => {
  backend.minWebBuild = '0';
  await page.goto('/en/sign-in');
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  await expect.poll(() => backend.apiRequests.some((r) => r.url().includes('/app/config'))).toBe(true);
  await expect(page.getByText('A new version of Aqarati is available.')).toHaveCount(0);
});
