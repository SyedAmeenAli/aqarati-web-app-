// The workspace navigation, data-driven: one entry per destination, with the roles that see it (approved grants
// from GET /me, as the app's workspace tabs) and whether its page is built. Only built pages are shown, so no item
// leads to a missing page. A later ticket adds its page under app/[locale]/(workspace)/workspace/<path> and sets
// ready: true here (see README.md). The guards and the API still decide access; this only shapes the menu.
import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';

type Me = components['schemas']['Me'];
type Grants = Pick<Me, 'role_grants'>;

export type NavId = 'listings' | 'projects' | 'bookings' | 'engagements' | 'profile';

export interface NavItem {
  id: NavId;
  /** The page under /<locale>, which also keeps the item selected on the pages below it. */
  path: string;
  /** Whether its page exists in this build. */
  ready: boolean;
  /** Whether the account's approved grants give it this destination. */
  shows(me: Grants): boolean;
}

const PROFESSIONAL_SUBTYPES: ReadonlySet<string> = new Set(['development', 'construction', 'architecture', 'interior_exterior']);

const approved = (me: Grants) => me.role_grants.filter((grant) => grant.state === 'approved');
const isAgent = (me: Grants) => approved(me).some(({ role, role_subtype }) => role === 'seller' && (role_subtype === 'agent' || role_subtype === 'aqarati_broker'));
const isProfessional = (me: Grants, subtype?: string) =>
  approved(me).some(({ role, role_subtype }) => role === 'professional' && PROFESSIONAL_SUBTYPES.has(role_subtype ?? '') && (!subtype || role_subtype === subtype));
const isProvider = (me: Grants) => approved(me).some(({ role }) => role === 'provider');

/** Every destination, in menu order. */
export const WORKSPACE_NAV: readonly NavItem[] = [
  { id: 'listings', path: '/workspace/listings', ready: true, shows: isAgent },
  { id: 'projects', path: '/workspace/projects', ready: true, shows: (me) => isProfessional(me, 'development') },
  { id: 'bookings', path: '/workspace/bookings', ready: true, shows: isProvider },
  { id: 'engagements', path: '/workspace/engagements', ready: true, shows: (me) => isProfessional(me) },
  // A maintenance provider keeps its categories and service area on its profile (as the app's T293).
  { id: 'profile', path: '/workspace/profile', ready: true, shows: (me) => isProfessional(me) || isProvider(me) },
];

/** The destinations this account sees: built and given by an approved grant. */
export function navFor(me: Grants, items: readonly NavItem[] = WORKSPACE_NAV): NavItem[] {
  return items.filter((item) => item.ready && item.shows(me));
}

/** The item of a page: its own path or a page below it; null when none. */
export function activeNav(items: readonly NavItem[], pathname: string, locale: Locale): NavId | null {
  const match = items.find((item) => {
    const path = `/${locale}${item.path}`;
    return pathname === path || pathname.startsWith(`${path}/`);
  });
  return match?.id ?? null;
}
