import { describe, expect, it } from 'vitest';
import { authFailureReason } from '../../src/platform/auth';

describe('authFailureReason', () => {
  it('gives every wrong-email or wrong-password answer the same reason, so no account is revealed', () => {
    for (const code of [
      'auth/invalid-credential',
      'auth/invalid-login-credentials',
      'auth/wrong-password',
      'auth/user-not-found',
      'auth/invalid-email',
      'auth/missing-password',
      'auth/tenant-id-mismatch',
    ]) {
      expect(authFailureReason(code), code).toBe('invalidCredentials');
    }
  });

  it('maps the other Firebase answers like the mobile app', () => {
    expect(authFailureReason('auth/user-disabled')).toBe('accountUnavailable');
    expect(authFailureReason('auth/user-token-expired')).toBe('sessionExpired');
    expect(authFailureReason('auth/too-many-requests')).toBe('tooManyRequests');
    expect(authFailureReason('auth/network-request-failed')).toBe('network');
    expect(authFailureReason('auth/internal-error')).toBe('unknown');
    expect(authFailureReason('')).toBe('unknown');
  });
});
