import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import {
  COMMENT_MAX,
  COMMENT_MIN,
  REPORT_NOTE_MAX,
  REPORT_REASONS,
  STARS,
  commentAcceptable,
  editBody,
  reviewBody,
  reviewOfTarget,
  reportProblemOf,
  reviewProblemOf,
  starsLabel,
  visibleAfterReview,
  type MyReview,
} from '../../src/features/reviews/model';

// Reviews (T294 on the app): the target and its eligibility reference, stars 1–5 with names in EN and AR, a comment
// of 10 to 500 code points, every new or edited review checked before it appears, REVIEW_NOT_ELIGIBLE explained,
// and a report once per user per review.
const refused = (status: number, code: string, details: string[] = []) =>
  new ApiError('response', status, code as never, code, `req-${status}`, details.map((detail) => ({ field: 'x', code: detail })));

const mine = (state: string, extra: Partial<MyReview> = {}): MyReview => ({
  id: '0192a1b2-c3d4-7e5f-8a6b-000000008001',
  state: state as MyReview['state'],
  stars: 4,
  comment: 'Good work, on time.',
  target: { kind: 'provider', id: 'prov-1', name: 'Blue Pipe Plumbing' },
  created_at: '2026-12-01T08:00:00Z',
  edited_at: null,
  version: 3,
  ...extra,
});

describe('limits, as the app and the contract', () => {
  it('stars 1 to 5, comment 10 to 500, report note 300, the app reasons', () => {
    expect(STARS).toEqual([1, 2, 3, 4, 5]);
    expect([COMMENT_MIN, COMMENT_MAX, REPORT_NOTE_MAX]).toEqual([10, 500, 300]);
    expect(REPORT_REASONS).toEqual(['spam', 'offensive', 'false', 'personal_data', 'other']);
  });

  it('a comment is 10 to 500 code points and not only spaces', () => {
    expect(commentAcceptable('Too short')).toBe(false);
    expect(commentAcceptable('Ten chars!')).toBe(true);
    expect(commentAcceptable(' '.repeat(12))).toBe(false);
    // Counted as sent (trimmed): 14 code points typed, 9 sent.
    expect(commentAcceptable('   Too short  ')).toBe(false);
    expect(commentAcceptable('  Ten chars!  ')).toBe(true);
    expect(commentAcceptable('x'.repeat(501))).toBe(false);
    expect(commentAcceptable('ممتاز جدًا وسريع')).toBe(true);
  });
});

describe('starsLabel: accessible names', () => {
  it('English digits in EN, Arabic digits in AR', () => {
    expect(starsLabel(3, 'en', '{value} of 5 stars')).toBe('3 of 5 stars');
    expect(starsLabel(3, 'ar', '{value} من ٥ نجوم')).toBe('٣ من ٥ نجوم');
  });
});

describe('reviewBody: exactly one target with its reference', () => {
  it('a provider with the completed booking', () => {
    expect(reviewBody({ kind: 'provider', targetId: 'p', referenceId: 'b' }, 5, '  Great service, thanks ')).toEqual({
      provider_id: 'p',
      booking_id: 'b',
      stars: 5,
      comment: 'Great service, thanks',
    });
  });

  it('a professional with the confirmed engagement', () => {
    expect(reviewBody({ kind: 'professional', targetId: 'f', referenceId: 'e' }, 4, 'Clear and on time.')).toEqual({
      professional_id: 'f',
      engagement_id: 'e',
      stars: 4,
      comment: 'Clear and on time.',
    });
  });
});

describe('editBody: only what changed, with the version', () => {
  it('stars and comment changed', () => {
    expect(editBody(mine('published'), 2, 'Slower than promised.')).toEqual({ version: 3, stars: 2, comment: 'Slower than promised.' });
  });

  it('only the comment', () => {
    expect(editBody(mine('published'), 4, 'Good work, on time, tidy.')).toEqual({ version: 3, comment: 'Good work, on time, tidy.' });
  });

  it('nothing changed: nothing to send', () => {
    expect(editBody(mine('published'), 4, ' Good work, on time. ')).toBeNull();
  });
});

describe('visibleAfterReview: the "Visible after review" label', () => {
  it('pending and under review, not published or removed', () => {
    expect(visibleAfterReview('pending_moderation')).toBe(true);
    expect(visibleAfterReview('under_review')).toBe(true);
    expect(visibleAfterReview('published')).toBe(false);
    expect(visibleAfterReview('removed')).toBe(false);
  });
});

describe('reviewOfTarget: one review per reviewer and target', () => {
  it('finds the caller review of a target', () => {
    const list = [mine('published'), mine('removed', { id: 'r2', target: { kind: 'professional', id: 'f', name: 'Gulf Builders' } })];
    expect(reviewOfTarget(list, 'provider', 'prov-1')?.id).toBe('0192a1b2-c3d4-7e5f-8a6b-000000008001');
    expect(reviewOfTarget(list, 'professional', 'f')?.id).toBe('r2');
    expect(reviewOfTarget(list, 'professional', 'prov-1')).toBeNull();
  });
});

describe('reviewProblemOf: a refused write or edit', () => {
  it('REVIEW_NOT_ELIGIBLE is explained', () => {
    expect(reviewProblemOf(refused(422, 'REVIEW_NOT_ELIGIBLE'))).toBe('notEligible');
  });

  it('own business, already reviewed, changed, removed', () => {
    expect(reviewProblemOf(refused(403, 'FORBIDDEN', ['SELF_OR_RELATED']))).toBe('self');
    expect(reviewProblemOf(refused(403, 'FORBIDDEN'))).toBe('notAllowed');
    expect(reviewProblemOf(refused(409, 'CONFLICT'))).toBe('already');
    expect(reviewProblemOf(refused(409, 'VERSION_MISMATCH'))).toBe('changed');
    expect(reviewProblemOf(refused(409, 'ILLEGAL_TRANSITION'))).toBe('removed');
  });

  it('invalid, gone, rate limit, unknown, failed', () => {
    expect(reviewProblemOf(refused(400, 'VALIDATION_FAILED'))).toBe('invalid');
    expect(reviewProblemOf(refused(404, 'NOT_FOUND'))).toBe('gone');
    expect(reviewProblemOf(refused(429, 'RATE_LIMITED'))).toBe('rateLimited');
    expect(reviewProblemOf(new ApiError('timeout', 0))).toBe('unknown');
    expect(reviewProblemOf(refused(409, 'IDEMPOTENCY_IN_PROGRESS'))).toBe('unknown');
    expect(reviewProblemOf(refused(500, 'INTERNAL'))).toBe('unknown');
    expect(reviewProblemOf(new Error('x'))).toBe('failed');
  });
});

describe('reportProblemOf: once per user per review', () => {
  it('409 CONFLICT: already reported (the API answer is shown)', () => {
    expect(reportProblemOf(refused(409, 'CONFLICT'))).toBe('already');
  });

  it('gone, not allowed, rate limit, unknown, failed', () => {
    expect(reportProblemOf(refused(404, 'NOT_FOUND'))).toBe('gone');
    expect(reportProblemOf(refused(403, 'ACCOUNT_SUSPENDED'))).toBe('notAllowed');
    expect(reportProblemOf(refused(429, 'RATE_LIMITED'))).toBe('rateLimited');
    expect(reportProblemOf(new ApiError('network', 0))).toBe('unknown');
    expect(reportProblemOf(refused(400, 'VALIDATION_FAILED'))).toBe('failed');
  });
});
