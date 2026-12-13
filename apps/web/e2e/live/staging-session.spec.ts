import { expect, test } from '../support/test';

// Sign-in against the real Firebase customer tenant and the real API of a deployed environment (never production):
// skipped unless E2E_LIVE_AUTH=1. Each run creates a disposable Firebase user with a random synthetic email and
// password and deletes it at the end; a leftover is removed by the API's orphan purge after 24 hours. That user has
// no Aqarati account (sign-up needs the phone code, W4), so GET /me answers 401 and the page signs out again.
// E2E_LIVE_EMAIL and E2E_LIVE_PASSWORD (a confirmed synthetic account, from the environment only) add the account
// page with the name. Needs: E2E_BASE_URL, LIVE_FIREBASE_API_KEY, LIVE_TENANT_ID.

const env = process.env;
const live = env.E2E_LIVE_AUTH === '1';
const IDENTITY = 'https://identitytoolkit.googleapis.com/v1';
// The key goes in a header, never the URL, so no report or error message shows it. The key accepts only the
// web app's own referrer.
const keyHeaders = (baseURL: string) => ({ 'X-Goog-Api-Key': env.LIVE_FIREBASE_API_KEY ?? '', Referer: `${new URL(baseURL).origin}/` });

test.describe('live sign-in on staging', () => {
  test.skip(!live, 'set E2E_LIVE_AUTH=1 to run against a deployed environment');

  let user: { email: string; password: string; idToken: string } | undefined;

  test.beforeAll(async ({ request, baseURL }) => {
    expect(new URL(baseURL!).hostname, 'never production').toMatch(/staging|localhost/);
    const email = `web-e2e-${crypto.randomUUID()}@example.test`;
    const password = `Aq9+${Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url')}`;
    const response = await request.post(`${IDENTITY}/accounts:signUp`, {
      headers: keyHeaders(baseURL!),
      data: { email, password, tenantId: env.LIVE_TENANT_ID, returnSecureToken: true },
    });
    expect(response.status(), 'disposable user created').toBe(200);
    user = { email, password, idToken: (await response.json()).idToken };
  });

  test.afterAll(async ({ request, baseURL }) => {
    if (!user) return;
    const response = await request.post(`${IDENTITY}/accounts:delete`, {
      headers: keyHeaders(baseURL!),
      data: { idToken: user.idToken, tenantId: env.LIVE_TENANT_ID },
    });
    expect(response.status(), 'disposable user deleted').toBe(200);
  });

  test('a wrong password and an unknown email get the same generic message', async ({ page }) => {
    await page.goto('/en/sign-in');
    await page.getByLabel('Email').fill(user!.email);
    await page.getByLabel('Password', { exact: true }).fill(`${user!.password}x`);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Email or password is incorrect.');
    await page.getByLabel('Email').fill(`nobody-${crypto.randomUUID()}@example.test`);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('Email or password is incorrect.');
  });

  test('the right password signs in to Firebase and the API answers the web origin (CORS)', async ({ page, baseURL }) => {
    await page.goto('/ar/sign-in');
    await page.getByLabel('البريد الإلكتروني').fill(user!.email);
    await page.getByLabel('كلمة المرور', { exact: true }).fill(user!.password);
    const me = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/v1/me' && response.request().method() === 'GET');
    await page.getByRole('button', { name: 'تسجيل الدخول' }).click();
    const response = await me;
    // CORS accepted the origin (T206): a refused origin gets 403 FORBIDDEN without CORS headers.
    expect(response.headers()['access-control-allow-origin']).toBe(new URL(baseURL!).origin);
    expect(response.status()).toBe(401);
    expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
    expect(response.request().headers()['authorization']).toMatch(/^Bearer /);
    await expect(page.getByRole('status')).toHaveText('يرجى تسجيل الدخول مرة أخرى.');
    expect(await page.evaluate(() => Object.keys(localStorage).length + document.cookie.length)).toBe(0);
  });

  test('a confirmed account sees its name', async ({ page }) => {
    test.skip(!env.E2E_LIVE_EMAIL || !env.E2E_LIVE_PASSWORD, 'needs E2E_LIVE_EMAIL and E2E_LIVE_PASSWORD');
    await page.goto('/en/sign-in');
    await page.getByLabel('Email').fill(env.E2E_LIVE_EMAIL!);
    await page.getByLabel('Password', { exact: true }).fill(env.E2E_LIVE_PASSWORD!);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/en\/account$/);
    await expect(page.locator('.account-name')).not.toBeEmpty();
  });
});
