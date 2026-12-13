// The account actions (mobile AccountController, T99). Each is one user intent; nothing here keeps a password, a
// name or a phone number beyond the call, and nothing is logged.
import { call, newIdempotencyKey, type ApiClient } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { Locale } from '../../lib/locale';
import { AuthFailure } from '../../platform/auth';

export type AccountProblem = 'network' | 'rateLimited' | 'generic';

export function accountProblem(error: unknown): AccountProblem {
  if (!(error instanceof ApiError)) return 'generic';
  if (error.kind !== 'response') return 'network';
  return error.code === 'RATE_LIMITED' ? 'rateLimited' : 'generic';
}

export type ProfileResult = { ok: true } | { ok: false; invalid: { firstName: boolean; lastName: boolean } } | { ok: false; problem: AccountProblem };

/** PATCH /me with the names that changed (trimmed). A 400 marks the fields it names; any other field is generic. */
export async function saveProfile(api: ApiClient, changes: { first_name?: string | undefined; last_name?: string | undefined }): Promise<ProfileResult> {
  const body: { first_name?: string; last_name?: string } = {};
  if (changes.first_name !== undefined) body.first_name = changes.first_name.trim();
  if (changes.last_name !== undefined) body.last_name = changes.last_name.trim();
  if (Object.keys(body).length === 0) return { ok: true };
  try {
    await call(api.PATCH('/me', { body }));
    return { ok: true };
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'VALIDATION_FAILED' || error.details.length === 0) {
      return { ok: false, problem: accountProblem(error) };
    }
    const invalid = { firstName: false, lastName: false };
    for (const { field } of error.details) {
      if (field === 'body.first_name') invalid.firstName = true;
      else if (field === 'body.last_name') invalid.lastName = true;
      else return { ok: false, problem: 'generic' };
    }
    return { ok: false, invalid };
  }
}

/** PATCH /me preferred_locale: the language of the account's emails and notifications. null when saved. */
export async function saveLanguage(api: ApiClient, locale: Locale): Promise<AccountProblem | null> {
  try {
    await call(api.PATCH('/me', { body: { preferred_locale: locale } }));
    return null;
  } catch (error) {
    return accountProblem(error);
  }
}

/** POST /auth/log-out-all: every refresh token of the account is revoked. null when done. */
export async function logOutAll(api: ApiClient): Promise<AccountProblem | null> {
  try {
    await call(api.POST('/auth/log-out-all', { params: { header: { 'Idempotency-Key': newIdempotencyKey() } } }));
    return null;
  } catch (error) {
    return accountProblem(error);
  }
}

export type DeleteResult = { kind: 'scheduled'; erasedOn: string } | { kind: 'recentSignIn' } | { kind: 'failed'; problem: AccountProblem };

/**
 * DELETE /me: needs a sign-in within the API's limit, so the password is confirmed with Firebase first. A 403 with
 * RECENT_SIGN_IN_REQUIRED asks for it again (as the app). No other call: POST /auth/step-up is the admin console's.
 */
export async function deleteAccount(api: ApiClient): Promise<DeleteResult> {
  try {
    const { deletion_scheduled_at } = await call(api.DELETE('/me'));
    return { kind: 'scheduled', erasedOn: deletion_scheduled_at };
  } catch (error) {
    if (error instanceof ApiError && error.status === 403 && error.details.some((detail) => detail.code === 'RECENT_SIGN_IN_REQUIRED')) {
      return { kind: 'recentSignIn' };
    }
    return { kind: 'failed', problem: accountProblem(error) };
  }
}

export type ReauthProblem = 'wrongPassword' | 'throttled' | 'unavailable' | 'network' | 'generic';

export function reauthProblem(error: unknown): ReauthProblem {
  if (!(error instanceof AuthFailure)) return 'generic';
  switch (error.reason) {
    case 'invalidCredentials':
      return 'wrongPassword';
    case 'tooManyRequests':
      return 'throttled';
    case 'accountUnavailable':
      return 'unavailable';
    case 'network':
      return 'network';
    default:
      return 'generic';
  }
}
