import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { apiFailure } from '../../src/features/onboarding/errors';
import { Registration } from '../../src/features/onboarding/registration';
import { EMPTY_VALUES } from '../../src/features/onboarding/rules';
import { deferAbandon, leaveShortSignUp, SOCIAL_PURPOSE, socialButtonsShown, validateSocialSignUp } from '../../src/features/onboarding/social';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';

const providerNotAllowed = () => new ApiError('response', 422, 'PROVIDER_NOT_ALLOWED');

describe('Short end-user sign-up after Google or Apple', () => {
  it('needs the names, the phone and the consent, never an email or a password', () => {
    const errors = validateSocialSignUp({ ...EMPTY_VALUES, first_name: 'Sara', last_name: 'Al Balushi', phone: '91234567', consent: true });
    expect(errors).toEqual({});
    const missing = validateSocialSignUp(EMPTY_VALUES);
    expect(Object.keys(missing).sort()).toEqual(['consent', 'first_name', 'last_name', 'phone'].sort());
  });

  it('creates no second Firebase user: the signed-in Google or Apple user is registered with the API', async () => {
    const auth = { createAccount: vi.fn(), sendEmailVerification: vi.fn(async () => {}), deleteCurrentUser: vi.fn(async () => {}) };
    const send = vi.fn(async () => ({ otp_channel: 'sms' as const }));
    const registration = new Registration<object>({ auth, send, newKey: () => 'k1' });
    expect(await registration.submitSignedIn({ purpose: SOCIAL_PURPOSE })).toEqual({ ok: true, channel: 'sms' });
    expect(auth.createAccount).not.toHaveBeenCalled();
    expect(auth.sendEmailVerification).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith({ purpose: 'user_to_shop' }, 'k1');
  });

  it('a final refusal removes the Google or Apple Firebase user, as for a password sign-up', async () => {
    const auth = { createAccount: vi.fn(), sendEmailVerification: vi.fn(), deleteCurrentUser: vi.fn(async () => {}) };
    const registration = new Registration<object>({ auth, send: async () => Promise.reject(providerNotAllowed()) });
    const result = await registration.submitSignedIn({ purpose: SOCIAL_PURPOSE });
    expect(result).toMatchObject({ ok: false, problem: 'providerNotAllowed', retryable: false });
    expect(auth.deleteCurrentUser).toHaveBeenCalledTimes(1);
  });
});

describe('PROVIDER_NOT_ALLOWED', () => {
  it('shows the "not allowed" message in English and Arabic', () => {
    expect(apiFailure(providerNotAllowed())).toEqual({ problem: 'providerNotAllowed', retryable: false, fieldErrors: {} });
    expect(en.onboarding.problems.providerNotAllowed).toBeTruthy();
    expect(ar.onboarding.problems.providerNotAllowed).toBeTruthy();
  });
});

describe('Where the Google and Apple buttons show', () => {
  it('on sign-in and the end-user path only, never on a business path', () => {
    expect(socialButtonsShown('signIn')).toBe(true);
    expect(socialButtonsShown('user_to_shop')).toBe(true);
    for (const purpose of ['real_estate_agent', 'construction_company', 'development_company', 'architecture_firm', 'interior_exterior_design'] as const) {
      expect(socialButtonsShown(purpose), purpose).toBe(false);
    }
  });
});

describe('The test credential of the local end-to-end server', () => {
  const ENV = {
    API_PUBLIC_ORIGIN: 'https://api.example.test',
    FIREBASE_API_KEY: `AIza${'E'.repeat(35)}`,
    FIREBASE_AUTH_DOMAIN: 'aqarati-e2e.firebaseapp.com',
    FIREBASE_PROJECT_ID: 'aqarati-e2e',
    FIREBASE_CUSTOMER_TENANT_ID: 'customer-e2e',
  };

  it('is used only with APP_ENV=development, never on staging or production', async () => {
    const { publicConfig } = await import('../../src/lib/public-config');
    // The credential reaches the page only from the server's config: the browser code holds none (bundle check in e2e).
    expect(publicConfig({ ...ENV, APP_ENV: 'development' }).firebase?.providerStub).toEqual({ google: 'e2e-google-id-token', apple: 'e2e-apple-id-token' });
    for (const APP_ENV of ['staging', 'production', 'dev', undefined]) expect(publicConfig({ ...ENV, APP_ENV }).firebase, String(APP_ENV)).not.toHaveProperty('providerStub');
  });
});

describe('Leaving the short sign-up (React StrictMode mounts, cleans up and mounts again in development)', () => {
  afterEach(() => vi.useRealTimers());

  it('a cleanup followed at once by the cancel of the remount never removes the user', () => {
    vi.useFakeTimers();
    const abandon = vi.fn();
    const pending = deferAbandon(abandon);
    pending.cancel();
    vi.runAllTimers();
    expect(abandon).not.toHaveBeenCalled();
  });

  it('a cleanup with no remount (the person really left) removes the user exactly once, on the next task', () => {
    vi.useFakeTimers();
    const abandon = vi.fn();
    const pending = deferAbandon(abandon);
    expect(abandon).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(abandon).toHaveBeenCalledTimes(1);
    pending.cancel();
    vi.runAllTimers();
    expect(abandon).toHaveBeenCalledTimes(1);
  });

  it('after the account is registered, leaving removes nothing', () => {
    vi.useFakeTimers();
    const abandon = vi.fn();
    expect(leaveShortSignUp({ open: true, registered: true, abandon })).toBeNull();
    expect(leaveShortSignUp({ open: false, registered: false, abandon })).toBeNull();
    vi.runAllTimers();
    expect(abandon).not.toHaveBeenCalled();
    leaveShortSignUp({ open: true, registered: false, abandon });
    vi.runAllTimers();
    expect(abandon).toHaveBeenCalledTimes(1);
  });
});
