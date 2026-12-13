import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import {
  ENGAGEMENT_NOTE_MAX,
  canCancelEngagement,
  canReviewEngagement,
  engagementBody,
  requestProblemOf,
  shownEngagementState,
  type EngagementLike,
} from '../../src/features/engagements/model';

// Request an engagement and the engagement page (`/<l>/engagements/[id]`), as the app's T291 request sheet and the
// contract's table: the client's request (note up to 300), its cancel while it waits, and the review window.
const refused = (status: number, code: string, details: string[] = []) =>
  new ApiError('response', status, code as never, code, `req-${status}`, details.map((detail) => ({ field: 'x', code: detail })));

const NOW = Date.parse('2026-12-05T08:00:00Z');
const engagement = (state: string, extra: Partial<EngagementLike> = {}): EngagementLike => ({
  state: state as EngagementLike['state'],
  my_role: 'client',
  expires_at: '2026-12-15T08:00:00Z',
  review_until: null,
  ...extra,
});

describe('engagementBody', () => {
  it('sends the trimmed note, or {} for none', () => {
    expect(engagementBody('  Villa in Bawshar ')).toEqual({ note: 'Villa in Bawshar' });
    expect(engagementBody('  ')).toEqual({});
    expect(ENGAGEMENT_NOTE_MAX).toBe(300);
  });
});

describe('shownEngagementState', () => {
  it('a request past its 14 days reads expired', () => {
    expect(shownEngagementState(engagement('requested', { expires_at: '2026-12-01T08:00:00Z' }), NOW)).toBe('expired');
    expect(shownEngagementState(engagement('requested'), NOW)).toBe('requested');
    expect(shownEngagementState(engagement('confirmed'), NOW)).toBe('confirmed');
  });
});

describe('canCancelEngagement: the client, while it waits', () => {
  it('requested and not expired', () => {
    expect(canCancelEngagement(engagement('requested'), NOW)).toBe(true);
    expect(canCancelEngagement(engagement('requested', { expires_at: '2026-12-01T08:00:00Z' }), NOW)).toBe(false);
    for (const state of ['confirmed', 'declined', 'cancelled', 'expired']) expect(canCancelEngagement(engagement(state), NOW)).toBe(false);
  });

  it('never the professional side', () => {
    expect(canCancelEngagement(engagement('requested', { my_role: 'professional' }), NOW)).toBe(false);
  });
});

describe('canReviewEngagement: confirmed, inside its review window', () => {
  it('until review_until', () => {
    expect(canReviewEngagement(engagement('confirmed', { review_until: '2027-01-30T08:00:00Z' }), NOW)).toBe(true);
    expect(canReviewEngagement(engagement('confirmed', { review_until: '2026-12-01T08:00:00Z' }), NOW)).toBe(false);
    expect(canReviewEngagement(engagement('confirmed'), NOW)).toBe(false);
    expect(canReviewEngagement(engagement('requested', { review_until: '2027-01-30T08:00:00Z' }), NOW)).toBe(false);
  });
});

describe('requestProblemOf: a refused request', () => {
  it('an open engagement already exists', () => {
    expect(requestProblemOf(refused(409, 'CONFLICT'))).toBe('open');
  });

  it('its own or a related company, or an account that may not ask', () => {
    expect(requestProblemOf(refused(403, 'FORBIDDEN', ['SELF_OR_RELATED']))).toBe('self');
    expect(requestProblemOf(refused(403, 'FORBIDDEN'))).toBe('notAllowed');
  });

  it('gone, too long, rate limit', () => {
    expect(requestProblemOf(refused(404, 'NOT_FOUND'))).toBe('gone');
    // Only a detail on the note means the note; any other 400 is a plain failure.
    expect(requestProblemOf(new ApiError('response', 400, 'VALIDATION_FAILED', 'x', 'req-400', [{ field: 'body.note', code: 'TOO_LONG' }]))).toBe('noteTooLong');
    expect(requestProblemOf(refused(400, 'VALIDATION_FAILED'))).toBe('failed');
    expect(requestProblemOf(refused(400, 'VALIDATION_FAILED', ['INVALID']))).toBe('failed');
    expect(requestProblemOf(refused(429, 'RATE_LIMITED'))).toBe('rateLimited');
  });

  it('no answer or in progress: unknown', () => {
    expect(requestProblemOf(new ApiError('network', 0))).toBe('unknown');
    expect(requestProblemOf(refused(409, 'IDEMPOTENCY_IN_PROGRESS'))).toBe('unknown');
    expect(requestProblemOf(refused(502, 'INTERNAL'))).toBe('unknown');
    expect(requestProblemOf(new Error('x'))).toBe('failed');
  });
});
