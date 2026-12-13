import { ApiError } from '../../api/errors';

/** invalid: unknown, used, expired or revoked (one message); rateLimited: too many attempts; error: could not load. */
export type LookupProblem = 'invalid' | 'rateLimited' | 'error';

/** An error of GET /invitations/{token}, with the API's wait (Retry-After) on 429. */
export function lookupProblem(error: unknown): { problem: LookupProblem; retryAfterSeconds?: number } {
  if (!(error instanceof ApiError) || error.kind !== 'response') return { problem: 'error' };
  if (error.status === 404 || error.status === 400) return { problem: 'invalid' };
  if (error.status !== 429) return { problem: 'error' };
  const wait = error.retryAfterSeconds;
  return wait !== undefined && wait > 0 ? { problem: 'rateLimited', retryAfterSeconds: wait } : { problem: 'rateLimited' };
}
