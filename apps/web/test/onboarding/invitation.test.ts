import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { lookupProblem } from '../../src/features/onboarding/invitation';

const response = (status: number, code?: ApiError['code'], retryAfterSeconds?: number) =>
  new ApiError('response', status, code, code ?? 'm', 'req-1', [], retryAfterSeconds);

describe('lookupProblem: errors of GET /invitations/{token}', () => {
  it('429 is the too-many-attempts message with the wait from Retry-After', () => {
    expect(lookupProblem(response(429, 'RATE_LIMITED', 120))).toEqual({ problem: 'rateLimited', retryAfterSeconds: 120 });
  });

  it('429 without a usable Retry-After: the message, no wait', () => {
    expect(lookupProblem(response(429, 'RATE_LIMITED'))).toEqual({ problem: 'rateLimited' });
    expect(lookupProblem(response(429, 'RATE_LIMITED', 0))).toEqual({ problem: 'rateLimited' });
  });

  it('404 and 400 are the invalid-link message', () => {
    expect(lookupProblem(response(404, 'NOT_FOUND'))).toEqual({ problem: 'invalid' });
    expect(lookupProblem(response(400, 'VALIDATION_FAILED'))).toEqual({ problem: 'invalid' });
  });

  it('no answer, a server error or anything else is the load error', () => {
    expect(lookupProblem(new ApiError('network', 0))).toEqual({ problem: 'error' });
    expect(lookupProblem(new ApiError('timeout', 0))).toEqual({ problem: 'error' });
    expect(lookupProblem(response(503, 'DEPENDENCY_UNAVAILABLE', 30))).toEqual({ problem: 'error' });
    expect(lookupProblem(response(500, 'INTERNAL'))).toEqual({ problem: 'error' });
    expect(lookupProblem(new Error('boom'))).toEqual({ problem: 'error' });
  });
});
