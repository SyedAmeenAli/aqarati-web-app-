import { ApiError } from '../../api/errors';
import { normaliseDigits } from './digits';

export { duration, formatNumber } from './wait';

/** Wrong codes in a row after which the API has invalidated the code: a new one must be asked for. */
export const MAX_WRONG_CODES = 5;

/** The keys of messages.onboarding.otp the verification can end with. */
export type OtpProblem = 'invalidCode' | 'limitReached' | 'rateLimited' | 'unavailable' | 'transferRequired' | 'network' | 'generic';

/** What was typed or pasted, as up to 6 ASCII digits (either digit set accepted). */
export function codeDigits(input: string): string {
  return normaliseDigits(input).replace(/[^0-9]/g, '').slice(0, 6);
}

/** An error of POST /auth/verify-phone/start or POST /auth/verify-phone, as the mobile app maps it. */
export function otpProblem(error: unknown): { problem: OtpProblem; retryAfterSeconds?: number } {
  if (!(error instanceof ApiError)) return { problem: 'generic' };
  if (error.kind !== 'response') return { problem: 'network' };
  switch (error.code) {
    case 'OTP_INVALID':
      return { problem: 'invalidCode' };
    case 'OTP_LIMIT_REACHED':
      return { problem: 'limitReached', ...(error.retryAfterSeconds === undefined ? {} : { retryAfterSeconds: error.retryAfterSeconds }) };
    case 'RATE_LIMITED':
      return { problem: 'rateLimited' };
    case 'DEPENDENCY_UNAVAILABLE':
      return { problem: 'unavailable' };
  }
  if (error.status === 409 && error.details.some((detail) => detail.code === 'TRANSFER_CONFIRMATION_REQUIRED')) return { problem: 'transferRequired' };
  return { problem: 'generic' };
}
