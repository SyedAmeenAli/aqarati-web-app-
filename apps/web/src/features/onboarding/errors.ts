import { ApiError } from '../../api/errors';
import type { AuthFailureReason } from '../../platform/auth';
import type { FieldErrors } from './rules';

/** The keys of messages.onboarding.problems a sign-up can end with (invalidInvitation: the invitation page). */
export type Problem = 'cannotCreate' | 'updateApp' | 'conflict' | 'rateLimited' | 'network' | 'validation' | 'generic' | 'invalidInvitation' | 'providerNotAllowed';

/** retryable: the server may not have finished, so the same request (same Idempotency-Key) may be sent again. */
export interface Failure {
  problem: Problem;
  retryable: boolean;
  fieldErrors: FieldErrors;
}

const failure = (problem: Problem, retryable = false, fieldErrors: FieldErrors = {}): Failure => ({ problem, retryable, fieldErrors });

/** A Firebase refusal of createUserWithEmailAndPassword: an email in use is never named as such. */
export function authProblem(reason: AuthFailureReason): Problem {
  if (reason === 'invalidCredentials') return 'cannotCreate';
  if (reason === 'tooManyRequests') return 'rateLimited';
  return reason === 'network' ? 'network' : 'generic';
}

/** An error of POST /auth/sign-up or POST /invitations/{token}/accept, as the mobile app maps it. */
export function apiFailure(error: unknown, { invitation = false } = {}): Failure {
  if (!(error instanceof ApiError)) return failure('generic', true);
  if (error.kind !== 'response') return failure('network', true);
  const { status, code, details } = error;
  if (status === 429) return failure('rateLimited', true);
  if (code === 'IDEMPOTENCY_IN_PROGRESS' || status >= 500) return failure('generic', true);
  if (invitation && code === 'NOT_FOUND') return failure('invalidInvitation');
  if (code === 'CONFLICT') return failure('conflict');
  // A Google or Apple account asked for a business purpose (T342).
  if (code === 'PROVIDER_NOT_ALLOWED') return failure('providerNotAllowed');
  if (code !== 'VALIDATION_FAILED') return failure('generic');
  if (details.some((detail) => detail.code === 'CONSENT_VERSION_MISMATCH')) return failure('updateApp');
  if (details.length === 0 || details.some((detail) => !detail.field.startsWith('body.'))) return failure('generic');
  const fieldErrors: FieldErrors = {};
  for (const { field, code: detail } of details) {
    fieldErrors[field.slice('body.'.length)] = detail === 'REQUIRED' ? 'fieldRequired' : detail === 'WILAYAT_AREA_MISMATCH' ? 'wilayatAreaMismatch' : 'fieldInvalid';
  }
  return failure('validation', false, fieldErrors);
}
