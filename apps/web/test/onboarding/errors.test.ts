import { describe, expect, it } from 'vitest';
import { ApiError, type ErrorDetail } from '../../src/api/errors';
import { apiFailure, authProblem } from '../../src/features/onboarding/errors';

const response = (status: number, code?: ApiError['code'], details: ErrorDetail[] = []) =>
  new ApiError('response', status, code, code ?? 'm', 'req-1', details);

describe('apiFailure: API errors of sign-up and invitation acceptance', () => {
  it('maps body field details to the form fields (REQUIRED, WILAYAT_AREA_MISMATCH, anything else)', () => {
    const failure = apiFailure(
      response(400, 'VALIDATION_FAILED', [
        { field: 'body.first_name', code: 'REQUIRED' },
        { field: 'body.organization.address.area_id', code: 'WILAYAT_AREA_MISMATCH' },
        { field: 'body.phone', code: 'INVALID_VALUE' },
      ]),
    );
    expect(failure).toEqual({
      problem: 'validation',
      retryable: false,
      fieldErrors: { first_name: 'fieldRequired', 'organization.address.area_id': 'wilayatAreaMismatch', phone: 'fieldInvalid' },
    });
  });

  it('a consent version mismatch asks for a reload; a detail outside the body or none at all is generic', () => {
    expect(apiFailure(response(400, 'VALIDATION_FAILED', [{ field: 'body.consent.terms_version', code: 'CONSENT_VERSION_MISMATCH' }])).problem).toBe('updateApp');
    expect(apiFailure(response(400, 'VALIDATION_FAILED', [{ field: 'header.Idempotency-Key', code: 'REQUIRED' }])).problem).toBe('generic');
    expect(apiFailure(response(400, 'VALIDATION_FAILED')).problem).toBe('generic');
  });

  it('retryable when the server may not have finished: no answer, 5xx, 429 or a request in progress', () => {
    expect(apiFailure(new ApiError('network', 0))).toMatchObject({ problem: 'network', retryable: true });
    expect(apiFailure(new ApiError('timeout', 0))).toMatchObject({ problem: 'network', retryable: true });
    expect(apiFailure(response(503, 'DEPENDENCY_UNAVAILABLE'))).toMatchObject({ problem: 'generic', retryable: true });
    expect(apiFailure(response(500, 'INTERNAL'))).toMatchObject({ problem: 'generic', retryable: true });
    expect(apiFailure(response(429, 'RATE_LIMITED'))).toMatchObject({ problem: 'rateLimited', retryable: true });
    expect(apiFailure(response(409, 'IDEMPOTENCY_IN_PROGRESS'))).toMatchObject({ problem: 'generic', retryable: true });
  });

  it('409 CONFLICT is the existing-account message; other answers end the attempt', () => {
    expect(apiFailure(response(409, 'CONFLICT'))).toEqual({ problem: 'conflict', retryable: false, fieldErrors: {} });
    expect(apiFailure(response(403, 'FORBIDDEN'))).toMatchObject({ problem: 'generic', retryable: false });
    expect(apiFailure(new Error('boom'))).toMatchObject({ problem: 'generic', retryable: true });
  });

  it('404 on an invitation is the invalid-link message', () => {
    expect(apiFailure(response(404, 'NOT_FOUND'), { invitation: true })).toMatchObject({ problem: 'invalidInvitation', retryable: false });
    expect(apiFailure(response(404, 'NOT_FOUND'))).toMatchObject({ problem: 'generic', retryable: false });
  });
});

describe('authProblem: Firebase answers to createUserWithEmailAndPassword', () => {
  it('an email in use (and other refusals) never says more than "could not create"; throttling is generic', () => {
    expect(authProblem('invalidCredentials')).toBe('cannotCreate');
    expect(authProblem('tooManyRequests')).toBe('rateLimited');
    expect(authProblem('network')).toBe('network');
    expect(authProblem('accountUnavailable')).toBe('generic');
    expect(authProblem('unknown')).toBe('generic');
  });
});
