import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { codeDigits, formatNumber, otpProblem } from '../../src/features/onboarding/otp';

describe('the 6-digit code input', () => {
  it('accepts both digit sets and pasted text, keeping 6 ASCII digits', () => {
    expect(codeDigits('123456')).toBe('123456');
    expect(codeDigits('١٢٣٤٥٦')).toBe('123456');
    expect(codeDigits('۱۲۳ ۴۵۶')).toBe('123456');
    expect(codeDigits('Your code: 123-456.')).toBe('123456');
    expect(codeDigits('1234567890')).toBe('123456');
    expect(codeDigits('abc')).toBe('');
  });

  it('shows numbers in Arabic-Indic digits in Arabic and ASCII in English', () => {
    expect(formatNumber(45, 'ar')).toBe('٤٥');
    expect(formatNumber(45, 'en')).toBe('45');
  });
});

describe('otpProblem', () => {
  const response = (status: number, code: ApiError['code'], details: { field: string; code: string }[] = [], retryAfter?: number) =>
    new ApiError('response', status, code, 'm', 'r', details, retryAfter);

  it('maps the phone verification errors as mobile does', () => {
    expect(otpProblem(response(401, 'OTP_INVALID'))).toEqual({ problem: 'invalidCode' });
    expect(otpProblem(response(429, 'OTP_LIMIT_REACHED', [], 600))).toEqual({ problem: 'limitReached', retryAfterSeconds: 600 });
    expect(otpProblem(response(429, 'RATE_LIMITED'))).toEqual({ problem: 'rateLimited' });
    expect(otpProblem(response(503, 'DEPENDENCY_UNAVAILABLE'))).toEqual({ problem: 'unavailable' });
    expect(otpProblem(response(409, 'CONFLICT', [{ field: 'phone', code: 'TRANSFER_CONFIRMATION_REQUIRED' }]))).toEqual({ problem: 'transferRequired' });
    expect(otpProblem(new ApiError('network', 0))).toEqual({ problem: 'network' });
    expect(otpProblem(new ApiError('timeout', 0))).toEqual({ problem: 'network' });
    expect(otpProblem(response(403, 'FORBIDDEN'))).toEqual({ problem: 'generic' });
  });
});
