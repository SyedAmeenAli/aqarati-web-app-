// One viewing (`/<l>/viewings/[id]`): what each side is offered now and what a refused change says, as the app's
// viewing_controller.dart. The API's table (decision D67) decides; the page only offers: the host confirms a
// requested viewing whose slot has not started, declines it, reschedules a confirmed one, marks a confirmed one
// completed once it has ended, and cancels either; the requester cancels either.
import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';

export type Viewing = components['schemas']['Viewing'];
export type ViewingAction = components['schemas']['ViewingAction'];
export type ViewingCancelReason = components['schemas']['ViewingCancelReason'];
export type ViewingLike = Pick<Viewing, 'state' | 'my_role'> & { slot: Pick<Viewing['slot'], 'starts_at' | 'ends_at'> };

/** The reasons a person may give (listing_unavailable is the system's only). */
export const CANCEL_REASONS = ['changed_plans', 'schedule_conflict', 'property_unavailable', 'other'] as const satisfies readonly ViewingCancelReason[];

export function viewingActions(viewing: ViewingLike, now: number): ViewingAction[] {
  const started = Date.parse(viewing.slot.starts_at) <= now;
  const ended = Date.parse(viewing.slot.ends_at) <= now;
  const open = viewing.state === 'requested' || viewing.state === 'confirmed';
  if (viewing.my_role === 'requester') return open ? ['cancel'] : [];
  if (viewing.state === 'requested') return [...(started ? [] : (['confirm'] as const)), 'decline', 'cancel'];
  if (viewing.state === 'confirmed') return [...(ended ? (['complete'] as const) : []), 'reschedule', 'cancel'];
  return [];
}

export type ViewingProblem =
  | 'changed'
  | 'listingUnavailable'
  | 'slotStarted'
  | 'slotNotEnded'
  | 'slotTaken'
  | 'notAllowed'
  | 'rateLimited'
  | 'network'
  | 'failed'
  /** 404: not this account's viewing (any more). */
  | 'gone';

/** The problems after which the viewing is read again. */
export const READ_AGAIN: ReadonlySet<ViewingProblem> = new Set([
  'changed',
  'listingUnavailable',
  'slotStarted',
  'slotNotEnded',
  'slotTaken',
  'notAllowed',
  // No answer: the change may have gone through, so the page shows what the API now holds.
  'network',
]);

export function viewingProblemOf(error: unknown, action: ViewingAction): ViewingProblem {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.kind !== 'response') return 'network';
  const detail = (code: string) => error.details.some((item) => item.code === code);
  switch (error.code) {
    case 'ILLEGAL_TRANSITION':
      if (detail('LISTING_UNAVAILABLE')) return 'listingUnavailable';
      if (detail('SLOT_STARTED')) return 'slotStarted';
      if (detail('SLOT_NOT_ENDED')) return 'slotNotEnded';
      return 'changed';
    case 'VERSION_MISMATCH':
      return 'changed';
    case 'SLOT_TAKEN':
      return 'slotTaken';
    case 'VALIDATION_FAILED':
      return detail('SLOT_IN_PAST') ? 'slotTaken' : 'failed';
    case 'NOT_FOUND':
      return action === 'reschedule' ? 'slotTaken' : 'gone';
    case 'FORBIDDEN':
      return 'notAllowed';
    case 'RATE_LIMITED':
      return 'rateLimited';
    default:
      return 'failed';
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isViewingId(value: string): boolean {
  return UUID.test(value);
}
