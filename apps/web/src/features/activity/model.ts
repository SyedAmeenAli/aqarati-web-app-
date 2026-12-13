// The Activity page's lists: the caller's viewings, maintenance bookings (as requester), engagements (as client) and
// reviews. The tab lives in the URL (?tab=, architecture 128.1); each row opens its detail route (P5-D2, T323/T324).
import type { Locale } from '../../lib/locale';

export const ACTIVITY_TABS = ['viewings', 'bookings', 'engagements', 'reviews'] as const;
export type ActivityTab = (typeof ACTIVITY_TABS)[number];

/** The tab named in the URL, from the fixed list only; viewings otherwise. */
export function tabFrom(value: string | null | undefined): ActivityTab {
  return (ACTIVITY_TABS as readonly string[]).includes(value ?? '') ? (value as ActivityTab) : 'viewings';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The detail route of one row, or null for an ID that is not a UUID (never a path built from other text). */
export function detailRoute(tab: ActivityTab, id: string, locale: Locale): string | null {
  return UUID.test(id) ? `/${locale}/${tab}/${id.toLowerCase()}` : null;
}

export type Tone = 'pending' | 'success' | 'danger' | 'neutral';

const TONES: Record<string, Tone> = {
  requested: 'pending',
  pending_moderation: 'pending',
  under_review: 'pending',
  confirmed: 'success',
  completed: 'success',
  published: 'success',
  declined: 'danger',
  removed: 'danger',
  cancelled: 'neutral',
  expired: 'neutral',
};

/** The colour of a state chip; an unknown state is neutral (its text says "Updated"). */
export function stateTone(state: string): Tone {
  return Object.hasOwn(TONES, state) ? TONES[state]! : 'neutral';
}
