// Helpers shared by the business pages (W6 part 3): the company of the account, the Aqarati Broker grant, one item
// among the caller's pages (the contract has no single GET for an engagement, a booking or one's own project) and
// what an engagement or booking action answer means. Pure.
import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';

type Me = components['schemas']['Me'];

const approved = (me: Pick<Me, 'role_grants'>) => me.role_grants.filter((grant) => grant.state === 'approved');

type Company = { id: string; owner: boolean };

/** The organisation of the account's approved grant of this role, with whether the caller owns it; else null. */
function organizationOf(me: Pick<Me, 'role_grants' | 'organizations'>, role: 'professional' | 'provider'): Company | null {
  for (const grant of approved(me)) {
    if (grant.role !== role) continue;
    const org = me.organizations.find((candidate) => candidate.id === grant.organization_id);
    if (org) return { id: org.id, owner: org.member_role === 'owner' };
  }
  return null;
}

/** The company the profile page shows: the professional grant's organisation first, else the provider grant's. */
export function profileOrganization(me: Pick<Me, 'role_grants' | 'organizations'>): Company | null {
  return organizationOf(me, 'professional') ?? organizationOf(me, 'provider');
}

/** The organisation of the approved maintenance provider grant: its categories and service area are edited there. */
export function providerOrganization(me: Pick<Me, 'role_grants' | 'organizations'>): Company | null {
  return organizationOf(me, 'provider');
}

/** The approved Aqarati Broker grant ID (its public page is /brokers/<grant id>), or null. */
export function brokerGrant(me: Pick<Me, 'role_grants'>): string | null {
  return approved(me).find(({ role, role_subtype }) => role === 'seller' && role_subtype === 'aqarati_broker')?.id ?? null;
}

/** Pages read at most to find one item (100 per page). */
export const SEARCH_PAGES = 10;

/** Reads page after page until it finds the item; null when it is not among them. */
export async function findInPages<T extends { id: string }>(
  read: (cursor: string | null) => Promise<{ items: T[]; next_cursor: string | null }>,
  id: string,
  maxPages = SEARCH_PAGES,
): Promise<T | null> {
  let cursor: string | null = null;
  for (let page = 0; page < maxPages; page++) {
    const { items, next_cursor }: { items: T[]; next_cursor: string | null } = await read(cursor);
    const found = items.find((item) => item.id === id);
    if (found) return found;
    if (!next_cursor) return null;
    cursor = next_cursor;
  }
  return null;
}

/** Why an engagement or booking action was not done. changed: ILLEGAL_TRANSITION, the item is read again. */
export type ActionProblem = 'changed' | 'forbidden' | 'gone' | 'network' | 'rateLimited' | 'generic';

export function actionProblemOf(error: unknown): ActionProblem {
  if (!(error instanceof ApiError)) return 'generic';
  if (error.kind !== 'response') return 'network';
  if (error.code === 'ILLEGAL_TRANSITION') return 'changed';
  if (error.status === 403) return 'forbidden';
  if (error.status === 404) return 'gone';
  if (error.status === 429) return 'rateLimited';
  return 'generic';
}

/** Arabic-Indic and Persian digits and the Arabic decimal mark, as Latin ones. */
export function latinDigits(text: string): string {
  return text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/٫/g, '.');
}

/** The words of a state; a state this page does not know (a newer API) gets the neutral word, never another state's. */
export function stateName(states: Record<string, string>, state: string, unknown: string): string {
  return Object.hasOwn(states, state) ? states[state]! : unknown;
}

/** A chip tone: never the only signal, the chip always has its words. */
export type Tone = 'success' | 'pending' | 'danger' | 'neutral';
