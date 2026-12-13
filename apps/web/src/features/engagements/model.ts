// Request an engagement and the engagement page (`/<l>/engagements/[id]`), as the app's T291 request sheet and the
// contract's table: the client's request (an optional note up to 300 code points) counts as its confirmation; the
// professional confirms within 14 days or it expires; the client may cancel while it waits; a confirmed engagement
// lets the client review the professional until review_until (60 days).
import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';

export type Engagement = components['schemas']['Engagement'];
export type EngagementCreate = components['schemas']['EngagementCreate'];
export type EngagementLike = Pick<Engagement, 'state' | 'my_role' | 'expires_at' | 'review_until'>;

export const ENGAGEMENT_NOTE_MAX = 300;
/** Pages of 100 read to find one engagement (as the bookings). */
export const LOOKUP_PAGES = 5;
export const LOOKUP_PAGE_SIZE = 100;

export function engagementBody(note: string): EngagementCreate {
  const text = note.trim();
  return text ? { note: text } : {};
}

/** The state shown now: a request past its 14 days reads expired (as the app). */
export function shownEngagementState(engagement: EngagementLike, now: number): Engagement['state'] {
  if (engagement.state === 'requested' && Date.parse(engagement.expires_at) <= now) return 'expired';
  return engagement.state;
}

export function canCancelEngagement(engagement: EngagementLike, now: number): boolean {
  return engagement.my_role === 'client' && shownEngagementState(engagement, now) === 'requested';
}

export function canReviewEngagement(engagement: EngagementLike, now: number): boolean {
  return engagement.my_role === 'client' && engagement.state === 'confirmed' && engagement.review_until !== null && Date.parse(engagement.review_until) > now;
}

export type RequestProblem = 'open' | 'self' | 'notAllowed' | 'gone' | 'noteTooLong' | 'rateLimited' | 'unknown' | 'failed';

export function requestProblemOf(error: unknown): RequestProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.kind !== 'response' || error.status >= 500 || error.code === 'IDEMPOTENCY_IN_PROGRESS') return 'unknown';
  if (error.status === 409) return 'open';
  if (error.status === 403) return error.details.some((item) => item.code === 'SELF_OR_RELATED') ? 'self' : 'notAllowed';
  if (error.status === 404) return 'gone';
  if (error.status === 400) return error.details.some((item) => item.field === 'body.note') ? 'noteTooLong' : 'failed';
  if (error.status === 429) return 'rateLimited';
  return 'failed';
}
