// Engagements (W6): states, filters and the actions of each side, as updateEngagement's table. Pure.
import type { components } from '../../../api/generated/openapi';
import type { Tone } from '../business';

export type Engagement = components['schemas']['Engagement'];
export type EngagementAction = components['schemas']['EngagementAction'];

export const ENGAGEMENT_FILTERS = ['all', 'requested', 'confirmed', 'declined', 'cancelled', 'expired'] as const;
export type EngagementFilter = (typeof ENGAGEMENT_FILTERS)[number];

export function engagementFilterFrom(value: string | null | undefined): EngagementFilter {
  return (ENGAGEMENT_FILTERS as readonly string[]).includes(value ?? '') ? (value as EngagementFilter) : 'all';
}

/** requested: the professional confirms or declines, the client cancels. Nothing else changes an engagement. */
export function engagementActions(engagement: Pick<Engagement, 'my_role' | 'state'>): EngagementAction[] {
  if (engagement.state !== 'requested') return [];
  return engagement.my_role === 'professional' ? ['confirm', 'decline'] : engagement.my_role === 'client' ? ['cancel'] : [];
}

export function engagementTone(state: string): Tone {
  return state === 'confirmed' ? 'success' : state === 'requested' ? 'pending' : state === 'declined' ? 'danger' : 'neutral';
}
