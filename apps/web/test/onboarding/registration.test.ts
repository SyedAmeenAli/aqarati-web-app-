import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { Registration, type RegistrationAuth } from '../../src/features/onboarding/registration';
import { AuthFailure } from '../../src/platform/auth';

type Body = { first_name: string };

function setup(answers: (() => Promise<{ otp_channel: 'sms' | 'whatsapp' }>)[]) {
  const auth: RegistrationAuth & { created: string[]; deleted: number } = {
    created: [],
    deleted: 0,
    createAccount: vi.fn(async function (this: void, email: string) {
      auth.created.push(email);
    }),
    sendEmailVerification: vi.fn(async () => {}),
    deleteCurrentUser: vi.fn(async () => {
      auth.deleted++;
    }),
  };
  const keys: string[] = [];
  const bodies: Body[] = [];
  let serial = 0;
  const registration = new Registration<Body>({
    auth,
    newKey: () => `key-${++serial}`,
    send: async (body, key) => {
      bodies.push(body);
      keys.push(key);
      const next = answers.shift();
      if (!next) throw new Error('no answer');
      return next();
    },
  });
  return { auth, registration, keys, bodies };
}

const ok = () => Promise.resolve({ otp_channel: 'whatsapp' as const });
const fail = (error: unknown) => () => Promise.reject(error);

describe('Registration: Firebase account first, then the API with one Idempotency-Key per intent', () => {
  it('creates the Firebase user, asks for the verification email, then registers', async () => {
    const { auth, registration, keys } = setup([ok]);
    await expect(registration.submit('sample@example.test', 'Harbour2026', { first_name: 'Sample' })).resolves.toEqual({ ok: true, channel: 'whatsapp' });
    expect(auth.created).toEqual(['sample@example.test']);
    expect(auth.sendEmailVerification).toHaveBeenCalledTimes(1);
    expect(keys).toEqual(['key-1']);
  });

  it('a network failure after the Firebase step: retry sends only the API call again, with the same key and body', async () => {
    const { auth, registration, keys, bodies } = setup([fail(new ApiError('network', 0)), fail(new ApiError('response', 503, 'DEPENDENCY_UNAVAILABLE')), ok]);
    const first = await registration.submit('sample@example.test', 'Harbour2026', { first_name: 'Sample' });
    expect(first).toMatchObject({ ok: false, problem: 'network', retryable: true });
    expect(registration.canRetry).toBe(true);
    expect(await registration.retry()).toMatchObject({ ok: false, retryable: true });
    expect(await registration.retry()).toEqual({ ok: true, channel: 'whatsapp' });
    expect(auth.createAccount).toHaveBeenCalledTimes(1);
    expect(auth.deleted).toBe(0);
    expect(keys).toEqual(['key-1', 'key-1', 'key-1']);
    expect(bodies).toEqual([{ first_name: 'Sample' }, { first_name: 'Sample' }, { first_name: 'Sample' }]);
    expect(registration.canRetry).toBe(false);
  });

  it('a second submit while a retry is pending is the same intent (no second Firebase account)', async () => {
    const { auth, registration, keys } = setup([fail(new ApiError('timeout', 0)), ok]);
    await registration.submit('sample@example.test', 'Harbour2026', { first_name: 'Sample' });
    await registration.submit('sample@example.test', 'Harbour2026', { first_name: 'Changed' });
    expect(auth.createAccount).toHaveBeenCalledTimes(1);
    expect(keys).toEqual(['key-1', 'key-1']);
  });

  it('a final API refusal deletes the new Firebase user, so the email can be used again; the next submit is a new intent', async () => {
    const refusal = new ApiError('response', 400, 'VALIDATION_FAILED', 'm', 'r', [{ field: 'body.phone', code: 'INVALID_VALUE' }]);
    const { auth, registration, keys } = setup([fail(refusal), ok]);
    expect(await registration.submit('sample@example.test', 'Harbour2026', { first_name: 'Sample' })).toEqual({
      ok: false,
      problem: 'validation',
      retryable: false,
      fieldErrors: { phone: 'fieldInvalid' },
    });
    expect(auth.deleted).toBe(1);
    expect(registration.canRetry).toBe(false);
    await expect(registration.retry()).rejects.toThrow();
    await registration.submit('sample@example.test', 'Harbour2026', { first_name: 'Sample' });
    expect(auth.createAccount).toHaveBeenCalledTimes(2);
    expect(keys).toEqual(['key-1', 'key-2']);
  });

  it('a Firebase refusal (email in use) never calls the API', async () => {
    const { auth, registration, keys } = setup([ok]);
    vi.mocked(auth.createAccount).mockRejectedValueOnce(new AuthFailure('invalidCredentials'));
    expect(await registration.submit('taken@example.test', 'Harbour2026', { first_name: 'Sample' })).toEqual({
      ok: false,
      problem: 'cannotCreate',
      retryable: false,
      fieldErrors: {},
    });
    expect(keys).toEqual([]);
    expect(auth.sendEmailVerification).not.toHaveBeenCalled();
  });

  it('a failed verification email does not stop the registration', async () => {
    const { auth, registration } = setup([ok]);
    vi.mocked(auth.sendEmailVerification).mockRejectedValueOnce(new AuthFailure('network'));
    expect(await registration.submit('sample@example.test', 'Harbour2026', { first_name: 'Sample' })).toEqual({ ok: true, channel: 'whatsapp' });
  });
});
