import { devices } from '@playwright/test';
import { expect, test } from '../support/test';
import { me } from '../session/fake-backend';
import { SOCIAL_USER, SocialBackend } from './fake-social';

// Apple sign-in in Safari on an iPhone (T365): a full-page redirect instead of a popup. Locally the redirect goes
// round to the same page with the test credential (APP_ENV=development); the result is read once on the way back
// and the person lands where they started. WebKit, iPhone 15.
test.skip(!!process.env.E2E_BASE_URL, 'needs the local server with the provider stand-in');
test.use({ ...devices['iPhone 15'], browserName: 'webkit' });

let backend: SocialBackend;

test.beforeEach(async ({ context, baseURL }) => {
  backend = new SocialBackend(new URL(baseURL!).origin);
  await backend.install(context);
});

test('/en: Apple on iPhone Safari redirects and returns to the page it started from', async ({ page, browserName }) => {
  expect(browserName).toBe('webkit');
  expect(await page.evaluate(() => navigator.userAgent)).toMatch(/iPhone/);
  backend.meAnswers = [{ status: 200, body: me() }];
  const start = `/en/sign-in?next=${encodeURIComponent('/en/activity')}`;
  await page.goto(start);
  const navigations: string[] = [];
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations.push(new URL(frame.url()).pathname + new URL(frame.url()).search);
  });
  await page.getByRole('button', { name: 'Continue with Apple' }).click();
  await expect(page).toHaveURL(/\/en\/activity$/);
  // Away and back to the sign-in page itself (the redirect), then on to the page asked for.
  expect(navigations[0]).toBe(start);
  expect(backend.signIns()).toEqual([{ provider: 'apple.com', link: false }]);
});

test('/ar: a new person on iPhone comes back to the short end-user sign-up', async ({ page }) => {
  backend.meAnswers = [{ status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'm', request_id: 'r', details: [] } } }];
  await page.goto('/ar/signup/user-to-shop');
  await page.getByRole('button', { name: 'المتابعة عبر Apple' }).click();
  await expect(page.getByText('تحقّق من اسمك، ثم أضف رقم هاتفك المحمول.')).toBeVisible();
  await expect(page.getByLabel('الاسم الأول')).toHaveValue(SOCIAL_USER.firstName);
  await expect(page).toHaveURL(/\/ar\/signup\/user-to-shop$/);
});
