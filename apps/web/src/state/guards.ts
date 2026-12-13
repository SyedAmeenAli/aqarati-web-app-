// Guards only shape navigation for usability, like the mobile app's (architecture chapter 12): the API checks
// every permission again, and a guard that lets a visitor through grants nothing.
import type { components } from '../api/generated/openapi';
import type { Locale } from '../lib/locale';

type Me = components['schemas']['Me'];

/** Why the visitor is signed out: shown on the sign-in page. idle: no activity for the idle period; deleted: the account was closed (W5). */
export type SignOutReason = 'signedOut' | 'signInAgain' | 'revoked' | 'idle' | 'deleted';

export type SessionState =
  | { status: 'loading' }
  /** Sign-in is not configured on this server. */
  | { status: 'unavailable' }
  /** GET /me could not be reached: a retry is offered. */
  | { status: 'error' }
  /** erasedOn: with reason deleted, when the account's data is erased (the 30-day grace notice). */
  | { status: 'signedOut'; reason?: SignOutReason; erasedOn?: string }
  | { status: 'suspended' }
  | { status: 'signedIn'; me: Me };

/** account: the (account) route group; workspace: the (workspace) route group. */
export type Area = 'account' | 'workspace';

/** phoneChanged: the account page after a new phone number was confirmed (W5). */
export type Notice = 'businessOnly' | 'switchWorkspace' | 'phoneChanged';

export type GuardResult =
  | { kind: 'allow' }
  | { kind: 'wait' }
  | { kind: 'retry' }
  | { kind: 'redirect'; to: string }
  | { kind: 'block'; notice: 'finishPhoneVerification' | 'accountLocked' };

const NOTICE_PARAMS: Record<string, Notice> = { 'business-only': 'businessOnly', 'switch-workspace': 'switchWorkspace', 'phone-changed': 'phoneChanged' };

/** Session guard, then the confirmed-account guard, then (workspace pages) the business and workspace guards. */
export function guard(state: SessionState, area: Area, locale: Locale, path: string): GuardResult {
  switch (state.status) {
    case 'loading':
      return { kind: 'wait' };
    case 'error':
      return { kind: 'retry' };
    case 'suspended':
      return { kind: 'redirect', to: `/${locale}/account-suspended` };
    case 'signedOut':
    case 'unavailable':
      return { kind: 'redirect', to: `/${locale}/sign-in?next=${encodeURIComponent(path)}` };
    case 'signedIn':
      break;
  }

  const { user, workspace } = state.me;
  switch (user.account_state) {
    case 'otp_pending':
      // Phone verification on the web comes with sign-up (W4).
      return { kind: 'block', notice: 'finishPhoneVerification' };
    case 'locked':
      return { kind: 'block', notice: 'accountLocked' };
    case 'deleted':
      // The session signs a deleted account out.
      return { kind: 'wait' };
    case 'active':
      break;
  }

  if (area === 'account') return { kind: 'allow' };
  if (!workspace.business_available) return { kind: 'redirect', to: `/${locale}/account?notice=business-only` };
  if (workspace.kind !== 'business') return { kind: 'redirect', to: `/${locale}/account?notice=switch-workspace` };
  if (!hasWorkspaceRole(state.me)) return { kind: 'redirect', to: `/${locale}/account?notice=business-only` };
  return { kind: 'allow' };
}

const PROFESSIONAL_SUBTYPES: ReadonlySet<string> = new Set(['development', 'construction', 'architecture', 'interior_exterior']);
const AGENT_SUBTYPES: ReadonlySet<string> = new Set(['agent', 'aqarati_broker']);

/** The workspace side of an account: a professional's, an agent's or Aqarati broker's, or a maintenance provider's. */
export type WorkspaceRole = 'professional' | 'agent' | 'provider';

/**
 * The account's workspace, as the mobile app's workspaceRoleOf (T293): an approved professional grant first, else an
 * approved agent or Aqarati broker grant, else an approved maintenance provider grant. Owners and buyers have none.
 */
export function workspaceRole(me: Pick<Me, 'role_grants'>): WorkspaceRole | null {
  const approved = me.role_grants.filter(({ state }) => state === 'approved');
  if (approved.some(({ role, role_subtype }) => role === 'professional' && PROFESSIONAL_SUBTYPES.has(role_subtype ?? ''))) return 'professional';
  if (approved.some(({ role, role_subtype }) => role === 'seller' && AGENT_SUBTYPES.has(role_subtype ?? ''))) return 'agent';
  if (approved.some(({ role }) => role === 'provider')) return 'provider';
  return null;
}

function hasWorkspaceRole(me: Me): boolean {
  return workspaceRole(me) !== null;
}

/** The page to open after sign-in: only a page of this site in the same language, never sign-in itself. */
export function safeReturnPath(value: string | null | undefined, locale: Locale): string | null {
  if (!value) return null;
  const match = /^\/(en|ar)\/[A-Za-z0-9\-_/]+(\?[A-Za-z0-9\-_=&%.]*)?$/.exec(value);
  if (!match || match[1] !== locale) return null;
  const path = value.split('?')[0]!;
  if (path.includes('//') || path.split('/').some((part) => part === '.' || part === '..')) return null;
  if (path === `/${locale}/sign-in` || path.startsWith(`/${locale}/sign-in/`)) return null;
  return value;
}

/** A notice named in the URL (?notice=), from a fixed list only: never text from the URL. */
export function noticeFrom(value: string | null | undefined): Notice | null {
  return (value && Object.hasOwn(NOTICE_PARAMS, value) ? NOTICE_PARAMS[value] : undefined) ?? null;
}
