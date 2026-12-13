import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { me, USER } from '../session/fake-backend';
import { SOCIAL_USER, SocialBackend } from './fake-social';

// Google and Apple sign-in for end users (T365) in English and Arabic, desktop (popup) mode: the local server sends
// a test credential instead of opening the provider (APP_ENV=development) and fake-social.ts answers for Firebase.
// The outcomes as the app's (T342): home, the phone code, the short end-user sign-up, the link to a password account.
test.skip(!!process.env.E2E_BASE_URL, 'needs the local server with the provider stand-in');

const T = {
  en: { google: 'Continue with Google', apple: 'Continue with Apple', or: 'OR CONTINUE WITH', first: 'First name', last: 'Last name', phone: 'Mobile number', email: 'Email', password: 'Password', signIn: 'Sign in', create: 'Create account', otp: 'Verify your phone', subtitle: 'Check your name, then add your mobile number.', link: 'You already have an account with this email. Sign in with your password once to link Google.' },
  ar: { google: 'المتابعة عبر Google', apple: 'المتابعة عبر Apple', or: 'أو تابع باستخدام', first: 'الاسم الأول', last: 'اسم العائلة', phone: 'رقم الجوال', email: 'البريد الإلكتروني', password: 'كلمة المرور', signIn: 'تسجيل الدخول', create: 'إنشاء الحساب', otp: 'تحقق من رقم جوالك', subtitle: 'تحقّق من اسمك، ثم أضف رقم هاتفك المحمول.', link: 'لديك حساب بهذا البريد الإلكتروني. سجّل الدخول بكلمة المرور مرة واحدة لربط Google.' },
} as const;

const BUSINESS_PATHS = ['agent', 'construction', 'development', 'architecture', 'interior-exterior'];

let backend: SocialBackend;

test.beforeEach(async ({ context, baseURL }) => {
  backend = new SocialBackend(new URL(baseURL!).origin);
  await backend.install(context);
});

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

for (const locale of ['en', 'ar'] as const) {
  const t = T[locale];

  test(`/${locale}: sign-in offers Google and Apple; an active account goes to the page it came for`, async ({ page }) => {
    backend.meAnswers = [{ status: 200, body: me() }];
    await page.goto(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/activity`)}`);
    await expect(page.getByText(t.or)).toBeVisible();
    await expect(page.getByRole('button', { name: t.apple })).toBeEnabled();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`sign-in-social-${locale}.png`, { fullPage: true });
    await page.getByRole('button', { name: t.google }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/activity$`));
    expect(backend.signIns()).toEqual([{ provider: 'google.com', link: false }]);
  });

  test(`/${locale}: with apple_sign_in off (staging until Apple is ready), only Google is offered`, async ({ page }) => {
    backend.flags = { apple_sign_in: false };
    await page.goto(`/${locale}/sign-in`);
    await expect(page.getByRole('button', { name: t.google })).toBeEnabled();
    await expect(page.getByRole('button', { name: t.apple })).toHaveCount(0);
    await page.goto(`/${locale}/signup/user-to-shop`);
    await expect(page.getByRole('button', { name: t.google })).toBeEnabled();
    await expect(page.getByRole('button', { name: t.apple })).toHaveCount(0);
  });

  test(`/${locale}: a new person gets the short end-user sign-up with the names filled in, then the phone code`, async ({ page }) => {
    backend.meAnswers = [{ status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'm', request_id: 'r', details: [] } } }, { status: 200, body: me({ state: 'otp_pending' }) }];
    await page.goto(`/${locale}/signup/user-to-shop`);
    await page.getByRole('button', { name: t.apple }).click();
    await expect(page.getByText(t.subtitle)).toBeVisible();
    await expect(page.getByLabel(t.first)).toHaveValue(SOCIAL_USER.firstName);
    await expect(page.getByLabel(t.last)).toHaveValue(SOCIAL_USER.lastName);
    await expect(page.getByLabel(t.email)).toHaveCount(0);
    await expect(page.getByLabel(t.password, { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: t.apple })).toHaveCount(0);
    expect(await seriousAxe(page)).toEqual([]);
    await page.getByLabel(t.phone).fill('91234567');
    await page.locator('#f-consent').check();
    await page.getByRole('button', { name: t.create }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/verify-phone$`));
    const [signUp] = backend.callsTo('POST /auth/sign-up');
    expect(signUp!.postDataJSON()).toMatchObject({ purpose: 'user_to_shop', first_name: SOCIAL_USER.firstName, last_name: SOCIAL_USER.lastName, phone: '+96891234567' });
    // No second Firebase user: Google or Apple made it.
    expect(backend.firebaseSignUps).toEqual([]);
  });

  test(`/${locale}: an email with a password account asks for the password once, then links Google`, async ({ page }) => {
    backend.mode = 'exists';
    backend.meAnswers = [{ status: 200, body: me() }];
    await page.goto(`/${locale}/sign-in`);
    await page.getByRole('button', { name: t.google }).click();
    await expect(page.getByRole('status').filter({ hasText: t.link })).toBeVisible();
    await expect(page.getByLabel(t.email)).toHaveValue(USER.email);
    await page.getByLabel(t.password).fill(USER.password);
    await page.getByRole('button', { name: t.signIn, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/account$`));
    expect(backend.idpRequests).toEqual([
      { provider: 'google.com', link: false },
      { provider: 'google.com', link: true },
    ]);
  });

  test(`/${locale}: no business sign-up path shows Google or Apple`, async ({ page }) => {
    for (const slug of BUSINESS_PATHS) {
      await page.goto(`/${locale}/signup/${slug}`);
      await expect(page.getByLabel(t.first)).toBeVisible();
      await expect(page.getByRole('button', { name: t.google }), slug).toHaveCount(0);
      await expect(page.getByRole('button', { name: t.apple }), slug).toHaveCount(0);
    }
  });
}
