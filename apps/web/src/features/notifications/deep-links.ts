// The aqarati:// links of notifications (the API's template catalogue, as the mobile app's T359 table) and the web
// route each one opens (decision P5-D2: one route per item; the detail pages come with their tickets). Anything else
// opens the notifications page: a link never leads outside the site or to a route not in this table.
import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';

type Me = components['schemas']['Me'];

export type LinkKind = 'verification' | 'listing' | 'viewing' | 'booking' | 'engagement' | 'review' | 'project';

/** host + path; {id} is a UUID. */
const SHAPES: readonly (readonly [LinkKind, readonly string[]])[] = [
  ['verification', ['verification']],
  ['listing', ['workspace', 'listings', '{id}']],
  ['viewing', ['viewings', '{id}']],
  ['booking', ['bookings', '{id}']],
  ['engagement', ['engagements', '{id}']],
  ['review', ['reviews', '{id}']],
  ['project', ['workspace', 'projects', '{id}']],
];

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const SCHEME = 'aqarati://';

/**
 * The row of a link, or null: anything that is not an aqarati:// link, a link with a user or a port, another host,
 * or a path that is not exactly the row's (an ID that is not a UUID, encoded characters, more or fewer segments).
 * A trailing slash, the query and the fragment are ignored.
 */
export function matchNotificationLink(link: string | null | undefined): { kind: LinkKind; id: string | null } | null {
  const text = link?.trim() ?? '';
  if (!text.startsWith(SCHEME)) return null;
  const rest = text.slice(SCHEME.length).split(/[?#]/)[0]!.replace(/\/$/, '');
  // Only the characters of the API's links: no @ (user), no : (port), no % (encoding), no dots.
  if (!/^[A-Za-z0-9/_-]+$/.test(rest)) return null;
  const segments = rest.split('/');
  for (const [kind, shape] of SHAPES) {
    if (segments.length !== shape.length) continue;
    let id: string | null = null;
    const matches = shape.every((part, i) => {
      const segment = segments[i]!;
      if (part !== '{id}') return segment === part;
      id = segment.toLowerCase();
      return UUID.test(segment);
    });
    if (matches) return { kind, id };
  }
  return null;
}

/** The reader's workspace frame for links, as the app's workspaceRoleOf. */
export type ReaderRole = 'professional' | 'agent' | 'provider';

const PROFESSIONALS: ReadonlySet<string> = new Set(['development', 'construction', 'architecture', 'interior_exterior']);

/**
 * The reader's frame, exactly as the app's workspaceRoleOf: only with the business workspace available and an
 * approved grant; a professional first, else an agent or Aqarati broker, else a maintenance provider (T293).
 */
export function readerRole(me: Pick<Me, 'role_grants' | 'workspace'>): ReaderRole | null {
  if (me.workspace.kind !== 'business' || !me.workspace.business_available) return null;
  const approved = me.role_grants.filter(({ state }) => state === 'approved');
  if (approved.some(({ role, role_subtype }) => role === 'professional' && PROFESSIONALS.has(role_subtype ?? ''))) return 'professional';
  if (approved.some(({ role, role_subtype }) => role === 'seller' && (role_subtype === 'agent' || role_subtype === 'aqarati_broker'))) return 'agent';
  if (approved.some(({ role }) => role === 'provider')) return 'provider';
  return null;
}

/**
 * The web route a notification opens. Engagement and review links reach both sides, so the reader decides (as the
 * app): a professional's engagement opens the workspace inbox, a review with a workspace the workspace's reviews.
 */
export function webRouteFor(link: string | null | undefined, locale: Locale, role: ReaderRole | null): string {
  const match = matchNotificationLink(link);
  const base = `/${locale}`;
  if (!match) return `${base}/notifications`;
  const { kind, id } = match;
  switch (kind) {
    case 'verification':
      return `${base}/verification`;
    case 'listing':
      return `${base}/workspace/listings/${id}`;
    case 'project':
      return `${base}/workspace/projects/${id}`;
    case 'viewing':
      return `${base}/viewings/${id}`;
    case 'booking':
      return `${base}/bookings/${id}`;
    case 'engagement':
      return role === 'professional' ? `${base}/workspace/engagements` : `${base}/engagements/${id}`;
    case 'review':
      // A maintenance provider has no web workspace yet (its frame comes with W6): its review links stay on the
      // notifications page rather than meeting the workspace guard's business-only notice.
      if (role === 'provider') return `${base}/notifications`;
      return role ? `${base}/workspace/reviews` : `${base}/reviews/${id}`;
  }
}
