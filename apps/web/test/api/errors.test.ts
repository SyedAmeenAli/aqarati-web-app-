import { describe, expect, it } from 'vitest';
import { ApiError, apiErrorFrom, retryAfterSeconds } from '../../src/api/errors';

const envelope = (code: string, extra: Record<string, unknown> = {}) => ({
  error: { code, message: 'Localized text', request_id: 'req-1', details: [], ...extra },
});

describe('apiErrorFrom', () => {
  it('maps the error envelope to a typed error', () => {
    const error = apiErrorFrom(409, new Headers(), envelope('DUPLICATE_LISTING', { details: [{ field: 'title', code: 'TAKEN' }] }));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      kind: 'response',
      status: 409,
      code: 'DUPLICATE_LISTING',
      message: 'Localized text',
      requestId: 'req-1',
      details: [{ field: 'title', code: 'TAKEN' }],
    });
  });

  it('keeps the HTTP status but no code when the body is not the envelope', () => {
    for (const body of [undefined, 'Bad gateway', { error: 'x' }, { error: { code: 1, message: 'm', request_id: 'r', details: [] } }]) {
      const error = apiErrorFrom(502, new Headers(), body);
      expect(error.kind).toBe('response');
      expect(error.status).toBe(502);
      expect(error.code).toBeUndefined();
      expect(error.requestId).toBeUndefined();
    }
  });

  it('carries Retry-After on 429 so the screen can say when to try again', () => {
    const error = apiErrorFrom(429, new Headers({ 'Retry-After': '17' }), envelope('RATE_LIMITED'));
    expect(error.code).toBe('RATE_LIMITED');
    expect(error.retryAfterSeconds).toBe(17);
  });
});

describe('retryAfterSeconds', () => {
  const now = Date.parse('2026-11-18T10:00:00Z');

  it('reads seconds and HTTP dates, never a negative or invalid value', () => {
    expect(retryAfterSeconds(new Headers({ 'Retry-After': '5' }), now)).toBe(5);
    expect(retryAfterSeconds(new Headers({ 'Retry-After': 'Wed, 18 Nov 2026 10:00:30 GMT' }), now)).toBe(30);
    expect(retryAfterSeconds(new Headers({ 'Retry-After': 'Wed, 18 Nov 2026 09:00:00 GMT' }), now)).toBe(0);
    expect(retryAfterSeconds(new Headers({ 'Retry-After': 'soon' }), now)).toBeUndefined();
    expect(retryAfterSeconds(new Headers({ 'Retry-After': '-3' }), now)).toBeUndefined();
    expect(retryAfterSeconds(new Headers(), now)).toBeUndefined();
  });
});
