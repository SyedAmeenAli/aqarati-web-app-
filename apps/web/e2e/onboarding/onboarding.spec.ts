import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '../support/test';
import { LOCAL_TENANT } from '../session/fake-backend';
import { apiErrorAnswer, AREA, CODE, INVITE_EMAIL, INVITE_TOKEN, NEW_PASSWORD, OnboardingBackend, TAKEN_EMAIL, WILAYAT } from './fake-onboarding';

// Sign-up (six paths), phone verification, forgot password and invitations against the stand-ins for Firebase
// and the API (fake-onboarding.ts), in English and Arabic, with axe and screenshots.

const T = {
  en: {
    picker: 'What brings you to Aqarati?',
    purposes: ['User to Shop', 'Real estate agent', 'Construction company', 'Property development company', 'Building architecture', 'Interior & exterior design'],
    first: 'First name',
    last: 'Last name',
    phone: 'Mobile number',
    email: 'Email',
    companyEmail: 'Company email',
    password: 'Password',
    retype: 'Retype password',
    agency: 'Agency / brokerage name',
    company: 'Company name',
    wilayat: 'Wilayat',
    governorate: 'Governorate',
    area: 'Area (optional)',
    line: 'Address line',
    both: 'Both',
    create: 'Create account',
    otpTitle: 'Verify your phone',
    code: 'Verification code',
    verify: 'Verify & continue',
    home: 'Welcome to Aqarati',
    verification: 'Verification',
  },
  ar: {
    picker: 'ما الذي يجمعك بعقاراتي؟',
    purposes: ['مستخدم للتسوّق', 'وسيط عقاري', 'شركة مقاولات', 'شركة تطوير عقاري', 'العمارة والتصميم الإنشائي', 'التصميم الداخلي والخارجي'],
    first: 'الاسم الأول',
    last: 'اسم العائلة',
    phone: 'رقم الجوال',
    email: 'البريد الإلكتروني',
    companyEmail: 'البريد الإلكتروني للشركة',
    password: 'كلمة المرور',
    retype: 'تأكيد كلمة المرور',
    agency: 'اسم الوكالة / شركة الوساطة',
    company: 'اسم الشركة',
    wilayat: 'الولاية',
    governorate: 'المحافظة',
    area: 'المنطقة (اختياري)',
    line: 'العنوان التفصيلي',
    both: 'كلاهما',
    create: 'إنشاء الحساب',
    otpTitle: 'تحقق من رقم جوالك',
    code: 'رمز التحقق',
    verify: 'تحقق وتابع',
    home: 'مرحبًا بك في عقاراتي',
    verification: 'التحقق',
  },
} as const;

const PATHS = [
  { purpose: 'user_to_shop', slug: 'user-to-shop', business: false },
  { purpose: 'real_estate_agent', slug: 'agent', business: true },
  { purpose: 'construction_company', slug: 'construction', business: true },
  { purpose: 'development_company', slug: 'development', business: true },
  { purpose: 'architecture_firm', slug: 'architecture', business: true },
  { purpose: 'interior_exterior_design', slug: 'interior-exterior', business: true },
] as const;

const GRANTS: Record<string, { role: string; role_subtype: string | null }> = {
  real_estate_agent: { role: 'seller', role_subtype: 'agent' },
  construction_company: { role: 'professional', role_subtype: 'construction' },
  development_company: { role: 'professional', role_subtype: 'development' },
  architecture_firm: { role: 'professional', role_subtype: 'architecture' },
  interior_exterior_design: { role: 'professional', role_subtype: 'interior_exterior' },
};

let backend: OnboardingBackend;

test.beforeEach(async ({ context, baseURL }) => {
  backend = new OnboardingBackend(new URL(baseURL!).origin);
  await backend.install(context);
});

async function seriousAxe(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

async function open(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  const headers = response!.headers();
  // Client-rendered, never cached, never indexed, no cookie.
  expect(headers['cache-control']).toMatch(/private/);
  expect(headers['cache-control']).toMatch(/no-store/);
  expect(headers['set-cookie']).toBeUndefined();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  return headers;
}

type Locale = 'en' | 'ar';

async function fillShared(page: Page, locale: Locale, email: string, { companyEmail = false } = {}) {
  const t = T[locale];
  await page.getByLabel(t.first).fill('Sample');
  await page.getByLabel(t.last).fill('Person');
  // Arabic: the number typed in Arabic-Indic digits.
  await page.getByLabel(t.phone).fill(locale === 'ar' ? '٩١٢٣ ٤٥٦٧' : '9123 4567');
  await page.getByLabel(companyEmail ? t.companyEmail : t.email, { exact: true }).fill(email);
  await page.getByLabel(t.password, { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel(t.retype).fill(NEW_PASSWORD);
  await page.getByRole('checkbox').check();
}

async function enterCode(page: Page, locale: Locale, code: string) {
  const t = T[locale];
  const input = page.getByLabel(t.code);
  const shown = locale === 'ar' ? code.replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d))) : code;
  await input.fill(shown);
  // Arabic shows and accepts Arabic-Indic digits (checked before the page moves on).
  await expect(input).toHaveValue(shown);
  await page.getByRole('button', { name: t.verify }).click();
}

for (const locale of ['en', 'ar'] as const) {
  const t = T[locale];

  test(`/${locale}/signup: the six purposes, as in the app`, async ({ page }) => {
    await open(page, `/${locale}/signup`);
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
    await expect(page.getByRole('heading', { level: 1, name: t.picker })).toBeVisible();
    for (const [index, title] of t.purposes.entries()) {
      await expect(page.getByRole('link', { name: title })).toHaveAttribute('href', `/${locale}/signup/${PATHS[index]!.slug}`);
    }
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`signup-picker-${locale}.png`, { fullPage: true });
  });

  for (const [index, { purpose, slug, business }] of PATHS.entries()) {
    test(`/${locale}/signup/${slug}: sign up, confirm the phone, then ${business ? 'verification' : 'home'}`, async ({ page }) => {
      backend.grant = GRANTS[purpose];
      const email = `sample.${slug}.${locale}@example.test`;
      await open(page, `/${locale}/signup/${slug}`);
      await expect(page.getByRole('heading', { level: 1, name: t.purposes[index]! })).toBeVisible();
      if (purpose === 'architecture_firm') await expect(page.getByLabel(t.wilayat)).toBeEnabled();
      expect(await seriousAxe(page)).toEqual([]);
      await expect(page).toHaveScreenshot(`signup-${slug}-${locale}.png`, { fullPage: true });

      await fillShared(page, locale, email, { companyEmail: business && purpose !== 'real_estate_agent' });
      if (purpose === 'real_estate_agent') await page.getByLabel(t.agency).fill('Sample Homes');
      if (business && purpose !== 'real_estate_agent') await page.getByLabel(t.company).fill('Sample Company');
      if (purpose === 'architecture_firm') {
        await page.getByLabel(t.governorate).selectOption({ index: 1 });
        await page.getByLabel(t.wilayat).selectOption(WILAYAT.id);
        await page.getByLabel(t.area).selectOption(AREA.id);
        await page.getByLabel(t.line).fill('Way 1, Building 2');
      }
      if (purpose === 'interior_exterior_design') await page.getByRole('radio', { name: t.both }).check();
      await page.getByRole('button', { name: t.create }).click();

      await expect(page).toHaveURL(new RegExp(`/${locale}/verify-phone$`));
      // Firebase first, on the customer tenant; then the API with the ID token and only the role fields.
      expect(backend.firebaseSignUps).toEqual([{ email, tenantId: process.env.E2E_BASE_URL ? expect.any(String) : LOCAL_TENANT }]);
      expect(backend.oobRequests).toEqual([{ requestType: 'VERIFY_EMAIL', email: undefined }]);
      const [signUp] = backend.callsTo('POST /auth/sign-up');
      expect(signUp!.headers()['authorization']).toMatch(/^Bearer /);
      expect(signUp!.headers()['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
      const body = signUp!.postDataJSON();
      expect(body).toMatchObject({ purpose, first_name: 'Sample', last_name: 'Person', phone: '+96891234567', locale, consent: { terms_version: '0.1', privacy_version: '0.1' } });
      expect(JSON.stringify(body)).not.toContain(NEW_PASSWORD);
      expect(JSON.stringify(body)).not.toContain('@');
      if (purpose === 'real_estate_agent') expect(body.agency_name).toBe('Sample Homes');
      if (purpose === 'architecture_firm') {
        expect(body.organization).toEqual({ name: 'Sample Company', address: { address_line: 'Way 1, Building 2', wilayat_id: WILAYAT.id, area_id: AREA.id } });
      }
      if (purpose === 'interior_exterior_design') expect(body.service_type).toBe('both');

      // The code: WhatsApp first; Arabic shows and accepts Arabic-Indic digits.
      await expect(page.getByRole('heading', { level: 1, name: t.otpTitle })).toBeVisible();
      expect(backend.callsTo('POST /auth/verify-phone/start')[0]!.postDataJSON()).toEqual({ channel: 'whatsapp' });
      await enterCode(page, locale, CODE);
      await expect(page).toHaveURL(new RegExp(`/${locale}/${business ? 'verification' : 'home'}$`));
      await expect(page.getByRole('heading', { level: 1, name: business ? t.verification : t.home })).toBeVisible();
      expect(backend.callsTo('POST /auth/verify-phone')[0]!.postDataJSON()).toEqual({ code: CODE, confirm_transfer: false });
    });
  }

  test(`/${locale}/verify-phone: wrong codes, then five wrong codes disable the input`, async ({ page }) => {
    await page.goto(`/${locale}/signup/user-to-shop`);
    await fillShared(page, locale, `sample.otp.${locale}@example.test`);
    await page.getByRole('button', { name: t.create }).click();
    await expect(page.getByRole('heading', { level: 1, name: t.otpTitle })).toBeVisible();
    // The code was sent: the page no longer says "sending".
    await expect(page.getByLabel(t.code)).toBeEnabled();
    expect(await seriousAxe(page)).toEqual([]);
    // The resend countdown ticks: masked, and its width may change by one digit, so the picture does not depend on timing.
    await expect(page).toHaveScreenshot(`verify-phone-${locale}.png`, { fullPage: true, maxDiffPixels: 300, mask: [page.getByRole('button', { name: locale === 'en' ? /Resend/ : /إعادة الإرسال/ })] });

    await enterCode(page, locale, '111111');
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(locale === 'en' ? 'The code is not correct or has expired.' : 'الرمز غير صحيح أو انتهت صلاحيته.');
    for (const code of ['222222', '333333', '444444', '555555']) await enterCode(page, locale, code);
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(locale === 'en' ? 'Too many wrong codes. Request a new code.' : 'رموز خاطئة كثيرة. اطلب رمزًا جديدًا.');
    await expect(page.getByLabel(t.code)).toBeDisabled();
    expect(backend.callsTo('POST /auth/verify-phone')).toHaveLength(5);
  });
}

test('OTP_LIMIT_REACHED: the wait from Retry-After, no code input', async ({ page }) => {
  backend.queue('POST /auth/verify-phone/start', apiErrorAnswer(429, 'OTP_LIMIT_REACHED', [], { 'retry-after': '600' }));
  await page.goto('/en/signup/user-to-shop');
  await fillShared(page, 'en', 'sample.limit@example.test');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText("You've asked for too many codes. Try again in 10 minutes.");
  await expect(page.getByLabel('Verification code')).toBeDisabled();
  await expect(page.getByRole('button', { name: /Resend in/ })).toBeDisabled();
});

test('a common password is refused in the browser before Firebase; the list loads only on the password step', async ({ page }) => {
  const lists: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/password-blocklist/')) lists.push(request.url());
  });
  await page.goto('/en/signup/user-to-shop');
  await page.getByLabel('First name').fill('Sample');
  expect(lists).toEqual([]);
  await fillShared(page, 'en', 'sample.common@example.test');
  await page.getByLabel('Password', { exact: true }).fill('Password1');
  await page.getByLabel('Retype password').fill('Password1');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('This password is too common.')).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  expect(lists).toHaveLength(1);
  expect(lists[0]).toMatch(/\/password-blocklist\/common-passwords\.[0-9a-f]{16}\.txt$/);
  expect(backend.firebaseSignUps).toEqual([]);
});

test('an email already registered gets the generic message with a sign-in link', async ({ page }) => {
  await page.goto('/en/signup/user-to-shop');
  await fillShared(page, 'en', TAKEN_EMAIL);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText("We couldn't create an account with these details. Try signing in instead.");
  await expect(page.getByRole('main').getByRole('alert').getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/en/sign-in');
  expect(backend.callsTo('POST /auth/sign-up')).toEqual([]);
});

test('Firebase created, the API call failed: Try again retries only the API call with the same key', async ({ page }) => {
  backend.queue('POST /auth/sign-up', { status: 0, body: undefined });
  await page.goto('/en/signup/user-to-shop');
  await fillShared(page, 'en', 'sample.retry@example.test');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText("We couldn't reach Aqarati.");
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page).toHaveURL(/\/en\/verify-phone$/);
  expect(backend.firebaseSignUps).toHaveLength(1);
  const keys = backend.callsTo('POST /auth/sign-up').map((request) => request.headers()['idempotency-key']);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  expect(backend.deletedUsers).toBe(0);
});

test('server field errors show on their fields; the new Firebase user is removed', async ({ page }) => {
  backend.queue('POST /auth/sign-up', apiErrorAnswer(400, 'VALIDATION_FAILED', [{ field: 'body.phone', code: 'INVALID_VALUE' }]));
  await page.goto('/en/signup/user-to-shop');
  await fillShared(page, 'en', 'sample.fields@example.test');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Please check the highlighted fields.');
  await expect(page.getByLabel('Mobile number')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Check this field.')).toBeVisible();
  expect(backend.deletedUsers).toBe(1);
});

for (const locale of ['en', 'ar'] as const) {
  test(`/${locale}/forgot: the same neutral message whether or not the account exists`, async ({ page }) => {
    const sent = locale === 'en' ? 'If an account exists for that address, a reset link is on its way.' : 'إن كان هناك حساب بهذا العنوان، فقد أُرسل إليه رابط إعادة التعيين.';
    const email = locale === 'en' ? 'Email' : 'البريد الإلكتروني';
    const send = locale === 'en' ? 'Send reset link' : 'إرسال رابط إعادة التعيين';
    await open(page, `/${locale}/forgot`);
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`forgot-${locale}.png`, { fullPage: true });
    await page.getByLabel(email).fill('sample.buyer@example.test');
    await page.getByRole('button', { name: send }).click();
    await expect(page.getByRole('status')).toHaveText(sent);
    await page.getByRole('button', { name: locale === 'en' ? 'Use a different email' : 'استخدام بريد آخر' }).click();
    await page.getByLabel(email).fill('sample.nobody@example.test');
    await page.getByRole('button', { name: send }).click();
    await expect(page.getByRole('status')).toHaveText(sent);
    expect(backend.oobRequests).toEqual([
      { requestType: 'PASSWORD_RESET', email: 'sample.buyer@example.test' },
      { requestType: 'PASSWORD_RESET', email: 'sample.nobody@example.test' },
    ]);
  });

  test(`/${locale}/invite: the invitation, accepted with a new account, then the phone`, async ({ page }) => {
    const accept = locale === 'en' ? 'Accept invitation' : 'قبول الدعوة';
    const headers = await open(page, `/${locale}/invite/${INVITE_TOKEN}`);
    // Sent before any sub-request, unlike the meta tag, which streams in later.
    expect(headers['referrer-policy']).toBe('no-referrer');
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
    await expect(page.getByText('Sample Maintenance LLC')).toBeVisible();
    await expect(page.getByText(locale === 'en' ? 'Services: Plumber, AC' : 'الخدمات: سباك، تكييف')).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expect(page).toHaveScreenshot(`invite-${locale}.png`, { fullPage: true });

    const t = T[locale];
    await page.getByLabel(t.first).fill('Sample');
    await page.getByLabel(t.last).fill('Person');
    await page.getByLabel(t.phone).fill('91234567');
    await page.getByLabel(locale === 'en' ? 'Invited email address' : 'البريد الإلكتروني المدعوّ').fill(INVITE_EMAIL);
    await page.getByLabel(t.password, { exact: true }).fill(NEW_PASSWORD);
    await page.getByLabel(t.retype).fill(NEW_PASSWORD);
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: accept }).click();

    await expect(page).toHaveURL(new RegExp(`/${locale}/verify-phone$`));
    const [acceptance] = backend.callsTo(`POST /invitations/${INVITE_TOKEN}/accept`);
    expect(acceptance!.headers()['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(acceptance!.postDataJSON()).toEqual({
      first_name: 'Sample',
      last_name: 'Person',
      phone: '+96891234567',
      consent: { terms_version: '0.1', privacy_version: '0.1' },
      locale,
    });
    await enterCode(page, locale, CODE);
    await expect(page).toHaveURL(new RegExp(`/${locale}/verification$`));
  });
}

test('an invitation link that is unknown, used or expired gets the invalid message', async ({ page }) => {
  await page.goto('/en/invite/UnknownInvitationToken_0123456789abcdefghij');
  await expect(page.getByRole('heading', { level: 1, name: 'Invitation not valid' })).toBeVisible();
  await expect(page.getByText('This invitation link is no longer valid. Ask Aqarati for a new one.')).toBeVisible();
});

for (const locale of ['en', 'ar'] as const) {
  test(`/${locale}/invite: a rate-limited lookup says too many attempts; Try again waits for Retry-After`, async ({ page }) => {
    const lookup = `GET /invitations/${INVITE_TOKEN}`;
    backend.queue(lookup, apiErrorAnswer(429, 'RATE_LIMITED', [], { 'retry-after': '3' }));
    await page.goto(`/${locale}/invite/${INVITE_TOKEN}`);
    await expect(page.getByText(locale === 'en' ? 'Too many attempts. Try again later.' : 'محاولات كثيرة. حاول مرة أخرى لاحقًا.')).toBeVisible();
    await expect(page.getByText(locale === 'en' ? /check your connection/ : /تحقق من اتصالك/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: locale === 'en' ? /^Try again in / : /^حاول مرة أخرى بعد / })).toBeDisabled();
    expect(await seriousAxe(page)).toEqual([]);

    await page.getByRole('button', { name: locale === 'en' ? 'Try again' : 'حاول مرة أخرى', exact: true }).click();
    await expect(page.getByText('Sample Maintenance LLC')).toBeVisible();
    expect(backend.callsTo(lookup)).toHaveLength(2);
  });
}

test('a rate-limited invitation lookup without Retry-After: the message and Try again at once', async ({ page }) => {
  const lookup = `GET /invitations/${INVITE_TOKEN}`;
  backend.queue(lookup, apiErrorAnswer(429, 'RATE_LIMITED'));
  await page.goto(`/en/invite/${INVITE_TOKEN}`);
  await expect(page.getByText('Too many attempts. Try again later.')).toBeVisible();
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByText('Sample Maintenance LLC')).toBeVisible();
  expect(backend.callsTo(lookup)).toHaveLength(2);
});

test('the invited email must be the address the invitation was sent to', async ({ page }) => {
  await page.goto(`/en/invite/${INVITE_TOKEN}`);
  await page.getByLabel('Invited email address').fill('other.person@example.test');
  await page.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(page.getByText('Use the email address the invitation was sent to.')).toBeVisible();
  expect(backend.firebaseSignUps).toEqual([]);
});

test('sign-in links to sign-up and to the password reset', async ({ page }) => {
  await page.goto('/en/sign-in');
  await expect(page.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/en/signup');
  await expect(page.getByRole('link', { name: 'Forgot your password?' })).toHaveAttribute('href', '/en/forgot');
});

async function signUpToCode(page: Page, email: string) {
  await page.goto('/en/signup/user-to-shop');
  await fillShared(page, 'en', email);
  await page.getByRole('button', { name: 'Create account' }).click();
}

test('GET /me fails right after sign-up: Try again reads it again, no second sign-up', async ({ page }) => {
  const down = apiErrorAnswer(503, 'DEPENDENCY_UNAVAILABLE');
  backend.queue('GET /me', down, down, down);
  await signUpToCode(page, 'sample.me@example.test');
  await expect(page.getByRole('main').getByRole('alert')).toContainText("We couldn't reach Aqarati.");
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page).toHaveURL(/\/en\/verify-phone$/);
  expect(backend.firebaseSignUps).toHaveLength(1);
  expect(backend.callsTo('POST /auth/sign-up')).toHaveLength(1);
});

test('a number verified on another account: moved only after confirming, with the same code', async ({ page }) => {
  backend.queue('POST /auth/verify-phone', apiErrorAnswer(409, 'CONFLICT', [{ field: 'phone', code: 'TRANSFER_CONFIRMATION_REQUIRED' }]));
  await signUpToCode(page, 'sample.transfer@example.test');
  await enterCode(page, 'en', CODE);
  await expect(page.getByRole('heading', { name: 'Move this number to your account?' })).toBeVisible();
  await page.getByRole('button', { name: 'Move the number' }).click();
  await expect(page).toHaveURL(/\/en\/home$/);
  const calls = backend.callsTo('POST /auth/verify-phone');
  expect(calls.map((request) => request.postDataJSON())).toEqual([
    { code: CODE, confirm_transfer: false },
    { code: CODE, confirm_transfer: true },
  ]);
  expect(calls[0]!.headers()['idempotency-key']).not.toBe(calls[1]!.headers()['idempotency-key']);
});

test('OTP_LIMIT_REACHED on the code check: the wait and no code input', async ({ page }) => {
  backend.queue('POST /auth/verify-phone', apiErrorAnswer(429, 'OTP_LIMIT_REACHED', [], { 'retry-after': '120' }));
  await signUpToCode(page, 'sample.verifylimit@example.test');
  await enterCode(page, 'en', CODE);
  await expect(page.getByRole('main').getByRole('alert')).toHaveText("You've asked for too many codes. Try again in 2 minutes.");
  await expect(page.getByLabel('Verification code')).toBeDisabled();
});

test('forgot password: Identity Platform throttling is shown generically', async ({ page }) => {
  await page.goto('/en/forgot');
  await page.getByLabel('Email').fill('sample.busy@example.test');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Too many attempts. Try again later.');
});

test('an invitation that is no longer valid at accept: the invalid message; the new Firebase user is removed', async ({ page }) => {
  backend.queue(`POST /invitations/${INVITE_TOKEN}/accept`, apiErrorAnswer(404, 'NOT_FOUND'));
  await page.goto(`/en/invite/${INVITE_TOKEN}`);
  await page.getByLabel('First name').fill('Sample');
  await page.getByLabel('Last name').fill('Person');
  await page.getByLabel('Mobile number').fill('91234567');
  await page.getByLabel('Invited email address').fill(INVITE_EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel('Retype password').fill(NEW_PASSWORD);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('This invitation link is no longer valid. Ask Aqarati for a new one.');
  expect(backend.deletedUsers).toBe(1);
});
