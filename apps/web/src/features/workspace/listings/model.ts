// My listings (W6): the owner's states, filters, actions and error answers, as the app's workspace
// (apps/mobile/lib/screens/workspace/listings/listing_stage.dart, listing_management_screen.dart,
// listing_manage/listing_actions_controller.dart). Pure: the pages render what these decide.
import { ApiError } from '../../../api/errors';
import type { components } from '../../../api/generated/openapi';

type Schemas = components['schemas'];
export type OwnerView = Schemas['PropertyOwnerView'];
export type StatusTarget = Schemas['PropertyStatusTarget'];

/** What a listing is, in the owner's words: the API keeps two states (review and life), the owner sees one. */
export type Stage = 'live' | 'inReview' | 'draft' | 'needsChanges' | 'refused' | 'hidden' | 'sold' | 'rented' | 'withdrawn' | 'expired';

type StageInput = Pick<OwnerView, 'verification_state' | 'lifecycle_state'>;

const ENDED: Partial<Record<string, Stage>> = { sold: 'sold', rented: 'rented', withdrawn: 'withdrawn', expired: 'expired' };
const REVIEW: Partial<Record<string, Stage>> = {
  approved: 'live',
  pending: 'inReview',
  draft: 'draft',
  resubmission_required: 'needsChanges',
  rejected: 'refused',
  hidden: 'hidden',
};

/** An ended listing is ended whatever its review said; a state this build does not know is "in review", never "live". */
export function stageOf(view: StageInput): Stage {
  const ended = Object.hasOwn(ENDED, view.lifecycle_state) ? ENDED[view.lifecycle_state] : undefined;
  if (ended) return ended;
  if (view.lifecycle_state !== 'active') return 'inReview';
  return (Object.hasOwn(REVIEW, view.verification_state) ? REVIEW[view.verification_state] : undefined) ?? 'inReview';
}

export type Via = 'agent' | 'aqarati_broker';

/** The ways the account may list from the workspace: its approved agent and Aqarati Broker grants. */
export function viasOf(grants: readonly { role: string; role_subtype?: string | null; state: string }[]): Via[] {
  return (['agent', 'aqarati_broker'] as const).filter((via) => grants.some((grant) => grant.role === 'seller' && grant.role_subtype === via && grant.state === 'approved'));
}

/** The tone of a state chip: never the only signal, the chip always has its words. */
export function stageTone(stage: Stage): 'success' | 'pending' | 'danger' | 'neutral' {
  switch (stage) {
    case 'live':
    case 'sold':
    case 'rented':
      return 'success';
    case 'inReview':
    case 'needsChanges':
      return 'pending';
    case 'refused':
      return 'danger';
    default:
      return 'neutral';
  }
}

/** The open change set of an approved listing: pending (its live values stay), refused, or nothing to say. */
export function changeState(view: Pick<OwnerView, 'pending_change'>): 'pending' | 'refused' | null {
  switch (view.pending_change?.state) {
    case 'pending':
      return 'pending';
    case 'rejected':
      return 'refused';
    default:
      return null;
  }
}

/** The state chips of the table, in order (?state= in the URL). */
export const LISTING_FILTERS = ['all', 'pending', 'live', 'changes', 'needs_changes', 'rejected', 'expired', 'hidden'] as const;
export type ListingFilter = (typeof LISTING_FILTERS)[number];

/** A filter named in the URL, from the fixed list only. */
export function filterFrom(value: string | null | undefined): ListingFilter {
  return (LISTING_FILTERS as readonly string[]).includes(value ?? '') ? (value as ListingFilter) : 'all';
}

type FilterQuery = { verification_state?: Schemas['PropertyVerificationState']; lifecycle_state?: Schemas['PropertyLifecycleState'] };

/** The GET /me/properties filters of a chip. "changes" has no API filter: approved listings, kept in the browser. */
export function filterQuery(filter: ListingFilter): FilterQuery {
  switch (filter) {
    case 'all':
      return {};
    case 'pending':
      return { verification_state: 'pending' };
    case 'live':
      return { verification_state: 'approved', lifecycle_state: 'active' };
    case 'changes':
      return { verification_state: 'approved' };
    case 'needs_changes':
      return { verification_state: 'resubmission_required' };
    case 'rejected':
      return { verification_state: 'rejected' };
    case 'expired':
      return { lifecycle_state: 'expired' };
    case 'hidden':
      return { verification_state: 'hidden' };
  }
}

/** Whether a row read for a chip is shown: only "changes" filters in the browser. */
export function keepsRow(filter: ListingFilter, view: Pick<OwnerView, 'pending_change'>): boolean {
  return filter !== 'changes' || changeState(view) === 'pending';
}

export type Action = 'edit' | 'availability' | 'markAs' | 'renew' | 'resubmit';

/** The actions of a listing at its state, as the app; each is one API call on one listing (no bulk actions). */
export function actionsFor(view: StageInput & Pick<OwnerView, 'can_renew'>): Action[] {
  const canRenew = view.can_renew ?? false;
  switch (stageOf(view)) {
    case 'live':
      return canRenew ? ['edit', 'availability', 'markAs', 'renew'] : ['edit', 'availability', 'markAs'];
    case 'needsChanges':
      return ['edit', 'resubmit'];
    case 'expired':
      return canRenew ? ['renew'] : [];
    default:
      return [];
  }
}

/** Mark as: rented is for rent listings only, sold for buy and invest listings; withdrawn for any. */
export function statusTargetsFor(listingType: Schemas['ListingType']): StatusTarget[] {
  return [listingType === 'rent' ? 'rented' : 'sold', 'withdrawn'];
}

/** Only an Aqarati Broker sale carries the agreed price (the API refuses it on every other listing). */
export function needsSalePrice(listedVia: Schemas['ListedVia'], target: StatusTarget): boolean {
  return listedVia === 'aqarati_broker' && target === 'sold';
}

/** OMR with up to three decimals, above zero: sent with exactly three, as the API's PositiveMoney. */
export function salePrice(text: string): string | null {
  const value = text.trim();
  if (!/^\d{1,12}(\.\d{1,3})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const money = `${BigInt(whole!).toString()}.${fraction.padEnd(3, '0')}`;
  return /^0\.000$/.test(money) ? null : money;
}

/** The listing documents a reviewer refused: each needs a replacement before Resubmit. */
export function refusedDocuments(view: Pick<OwnerView, 'documents'>) {
  return (view.documents ?? []).filter((document) => document.state === 'rejected');
}

/** Why an action was not done (the app's ListingActionProblem). */
export type Problem = 'network' | 'rateLimited' | 'notEditable' | 'stale' | 'notRenewable' | 'documentsIncomplete' | 'generic';

export function problemOf(error: unknown): Problem {
  if (!(error instanceof ApiError)) return 'generic';
  if (error.kind !== 'response') return 'network';
  if (error.code === 'VERSION_MISMATCH') return 'stale';
  if (error.code === 'ILLEGAL_TRANSITION') {
    return error.details.some((detail) => detail.code === 'NOT_RENEWABLE') ? 'notRenewable' : 'notEditable';
  }
  if (error.details.some((detail) => detail.code === 'DOCUMENTS_INCOMPLETE')) return 'documentsIncomplete';
  if (error.code === 'IDEMPOTENCY_IN_PROGRESS') return 'network';
  if (error.code === 'RATE_LIMITED') return 'rateLimited';
  return 'generic';
}

/** After these answers the listing may have changed: it is read again, with the message. */
export function readsAgain(problem: Problem): boolean {
  return problem === 'stale' || problem === 'notEditable' || problem === 'notRenewable';
}

/** Only an unknown outcome keeps the Idempotency-Key: the retry is then the same action. */
export function keepsKey(problem: Problem): boolean {
  return problem === 'network';
}
