// Reviews (architecture 126.4, the app's T294): one review per reviewer and target, made eligible by a completed
// booking (provider), a confirmed engagement inside its window (professional) or a completed viewing the seller hosted
// (seller: the contract's viewing carries no seller grant, so the web, as the app, offers none). Stars 1 to 5, a
// comment of 10 to 500 code points; every new or edited review waits for moderation ("Visible after review"). A report
// is once per user per review (409 CONFLICT answers a second one).
import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';
import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import { codePoints } from '../../lib/text-limit';

export type MyReview = components['schemas']['MyReview'];
export type ReviewCreate = components['schemas']['ReviewCreate'];
export type ReviewUpdate = components['schemas']['ReviewUpdate'];
export type ReviewState = components['schemas']['ReviewState'];
export type ReviewTargetKind = components['schemas']['ReviewTargetKind'];
export type ReportReason = components['schemas']['ReviewReportReason'];

export const STARS = [1, 2, 3, 4, 5] as const;
export const COMMENT_MIN = 10;
export const COMMENT_MAX = 500;
export const REPORT_NOTE_MAX = 300;
export const REPORT_REASONS = ['spam', 'offensive', 'false', 'personal_data', 'other'] as const satisfies readonly ReportReason[];
/** Pages of 50 read to know the caller's reviews (as the app: at most 5). */
export const LOOKUP_PAGES = 5;
export const LOOKUP_PAGE_SIZE = 50;

/** 10 to 500 code points as sent (trimmed), so the form refuses what the API would. */
export function commentAcceptable(comment: string): boolean {
  const count = codePoints(comment.trim());
  return count >= COMMENT_MIN && count <= COMMENT_MAX;
}

/** The accessible name of a star: "{value} of 5 stars" with the digits of the page language. */
export function starsLabel(value: number, locale: Locale, template: string): string {
  return template.replace('{value}', formatCount(value, locale));
}

/** What a new review is about: the target and the item that makes it eligible. */
export interface ReviewTarget {
  kind: Exclude<ReviewTargetKind, 'seller'>;
  targetId: string;
  referenceId: string;
}

export function reviewBody(target: ReviewTarget, stars: number, comment: string): ReviewCreate {
  const text = comment.trim();
  return target.kind === 'provider'
    ? { provider_id: target.targetId, booking_id: target.referenceId, stars, comment: text }
    : { professional_id: target.targetId, engagement_id: target.referenceId, stars, comment: text };
}

/** An edit: only what changed, with the version read; null when nothing changed. */
export function editBody(review: Pick<MyReview, 'version' | 'stars' | 'comment'>, stars: number, comment: string): ReviewUpdate | null {
  const text = comment.trim();
  const body: ReviewUpdate = { version: review.version };
  if (stars !== review.stars) body.stars = stars;
  if (text !== review.comment.trim()) body.comment = text;
  return Object.keys(body).length > 1 ? body : null;
}

/** Waiting for a moderator: hidden from the public until approved. */
export function visibleAfterReview(state: string): boolean {
  return state === 'pending_moderation' || state === 'under_review';
}

/** The caller's review of a target (one per reviewer and target), or null. */
export function reviewOfTarget(reviews: readonly MyReview[], kind: ReviewTargetKind, targetId: string): MyReview | null {
  return reviews.find((review) => review.target.kind === kind && review.target.id === targetId) ?? null;
}

export type ReviewProblem =
  | 'notEligible'
  | 'self'
  | 'already'
  | 'changed'
  | 'removed'
  | 'notAllowed'
  | 'invalid'
  | 'gone'
  | 'rateLimited'
  | 'unknown'
  | 'failed';

/** What a refused write or edit says. unknown: no answer, a 5xx or in progress; the values and the key are kept. */
export function reviewProblemOf(error: unknown): ReviewProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.kind !== 'response' || error.status >= 500 || error.code === 'IDEMPOTENCY_IN_PROGRESS') return 'unknown';
  switch (error.code) {
    case 'REVIEW_NOT_ELIGIBLE':
      return 'notEligible';
    case 'CONFLICT':
      return 'already';
    case 'VERSION_MISMATCH':
      return 'changed';
    case 'ILLEGAL_TRANSITION':
      return 'removed';
    case 'VALIDATION_FAILED':
      return 'invalid';
    case 'NOT_FOUND':
      return 'gone';
    case 'RATE_LIMITED':
      return 'rateLimited';
  }
  if (error.status === 403) return error.details.some((item) => item.code === 'SELF_OR_RELATED') ? 'self' : 'notAllowed';
  return 'failed';
}

export type ReportProblem = 'already' | 'gone' | 'notAllowed' | 'rateLimited' | 'unknown' | 'failed';

export function reportProblemOf(error: unknown): ReportProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.kind !== 'response' || error.status >= 500 || error.code === 'IDEMPOTENCY_IN_PROGRESS') return 'unknown';
  if (error.status === 409) return 'already';
  if (error.status === 404) return 'gone';
  if (error.status === 403) return 'notAllowed';
  if (error.status === 429) return 'rateLimited';
  return 'failed';
}
