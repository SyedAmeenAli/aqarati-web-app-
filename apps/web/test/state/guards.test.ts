import { describe, expect, it } from 'vitest';
import type { components } from '../../src/api/generated/openapi';
import { guard, noticeFrom, safeReturnPath, type SessionState } from '../../src/state/guards';

type Me = components['schemas']['Me'];
type Grant = Pick<Me['role_grants'][number], 'role' | 'role_subtype'> & { state?: Me['role_grants'][number]['state'] };

const AGENT: Grant = { role: 'seller', role_subtype: 'agent' };

function me({
  state = 'active',
  business = false,
  kind = business ? 'business' : 'buyer',
  grants = business ? [AGENT] : [],
}: { state?: Me['user']['account_state']; business?: boolean; kind?: Me['workspace']['kind']; grants?: Grant[] } = {}): Me {
  return {
    user: { id: 'u1', email: 'a@example.test', phone: null, phone_verified: state === 'active', first_name: 'Sample', last_name: 'Agent', preferred_locale: 'en', account_state: state, created_at: '2026-11-01T00:00:00Z' },
    roles: business ? ['buyer', 'seller'] : ['buyer'],
    role_grants: grants.map((grant, i) => ({ id: `g${i}`, rejection_reason: null, organization_id: null, state: 'approved', ...grant })),
    workspace: { kind, business_available: business },
    organizations: [],
  };
}

const signedIn = (options?: Parameters<typeof me>[0]): SessionState => ({ status: 'signedIn', me: me(options) });

describe('session guard', () => {
  it('waits while the session is restored, so nothing flashes', () => {
    expect(guard({ status: 'loading' }, 'account', 'en', '/en/account')).toEqual({ kind: 'wait' });
  });

  it('sends a signed-out visitor to sign-in with the page to come back to', () => {
    expect(guard({ status: 'signedOut' }, 'account', 'ar', '/ar/account')).toEqual({ kind: 'redirect', to: '/ar/sign-in?next=%2Far%2Faccount' });
    expect(guard({ status: 'signedOut', reason: 'revoked' }, 'workspace', 'en', '/en/workspace')).toEqual({ kind: 'redirect', to: '/en/sign-in?next=%2Fen%2Fworkspace' });
    expect(guard({ status: 'unavailable' }, 'account', 'en', '/en/account')).toEqual({ kind: 'redirect', to: '/en/sign-in?next=%2Fen%2Faccount' });
  });

  it('sends a suspended account to the suspension page', () => {
    expect(guard({ status: 'suspended' }, 'account', 'en', '/en/account')).toEqual({ kind: 'redirect', to: '/en/account-suspended' });
    expect(guard({ status: 'suspended' }, 'workspace', 'ar', '/ar/workspace')).toEqual({ kind: 'redirect', to: '/ar/account-suspended' });
  });

  it('offers a retry when GET /me could not be reached', () => {
    expect(guard({ status: 'error' }, 'account', 'en', '/en/account')).toEqual({ kind: 'retry' });
  });
});

describe('confirmed-account guard', () => {
  it('lets an active account in', () => {
    expect(guard(signedIn(), 'account', 'en', '/en/account')).toEqual({ kind: 'allow' });
  });

  it('asks an account waiting for its phone code to finish in the app', () => {
    for (const area of ['account', 'workspace'] as const) {
      expect(guard(signedIn({ state: 'otp_pending' }), area, 'en', `/en/${area}`)).toEqual({ kind: 'block', notice: 'finishPhoneVerification' });
    }
  });

  it('shows the locked notice to a locked account', () => {
    expect(guard(signedIn({ state: 'locked' }), 'account', 'en', '/en/account')).toEqual({ kind: 'block', notice: 'accountLocked' });
  });

  it('waits on a deleted account while the session signs it out', () => {
    expect(guard(signedIn({ state: 'deleted' }), 'account', 'en', '/en/account')).toEqual({ kind: 'wait' });
  });
});

describe('business and workspace guards', () => {
  it('sends a buyer from a workspace page to the account page with a message', () => {
    expect(guard(signedIn(), 'workspace', 'ar', '/ar/workspace')).toEqual({ kind: 'redirect', to: '/ar/account?notice=business-only' });
  });

  it('like the mobile app (T293), lets an approved agent, Aqarati broker, professional or maintenance provider with the business workspace in', () => {
    for (const grants of [
      [AGENT],
      [{ role: 'seller', role_subtype: 'aqarati_broker' }],
      [{ role: 'provider', role_subtype: null }],
      ...(['development', 'construction', 'architecture', 'interior_exterior'] as const).map((role_subtype): Grant[] => [{ role: 'professional', role_subtype }]),
    ] satisfies Grant[][]) {
      expect(guard(signedIn({ business: true, grants }), 'workspace', 'en', '/en/workspace'), JSON.stringify(grants)).toEqual({ kind: 'allow' });
    }
  });

  it('like the mobile app (T293), has no workspace for owners or grants not approved', () => {
    for (const grants of [
      [{ role: 'seller', role_subtype: 'owner' }],
      [{ role: 'provider', role_subtype: null, state: 'pending_verification' }],
      [{ role: 'provider', role_subtype: null, state: 'suspended' }],
      [{ ...AGENT, state: 'pending_verification' }],
      [{ role: 'professional', role_subtype: 'development', state: 'suspended' }],
    ] satisfies Grant[][]) {
      expect(guard(signedIn({ business: true, grants }), 'workspace', 'en', '/en/workspace'), JSON.stringify(grants)).toEqual({
        kind: 'redirect',
        to: '/en/account?notice=business-only',
      });
    }
  });

  it('asks an approved business account on its buyer workspace to switch', () => {
    expect(guard(signedIn({ business: true, kind: 'buyer' }), 'workspace', 'en', '/en/workspace')).toEqual({
      kind: 'redirect',
      to: '/en/account?notice=switch-workspace',
    });
  });

  it('never lets an admin workspace into the customer workspace', () => {
    expect(guard(signedIn({ business: false, kind: 'admin' }), 'workspace', 'en', '/en/workspace')).toEqual({
      kind: 'redirect',
      to: '/en/account?notice=business-only',
    });
  });

  it('applies no business rule to account pages', () => {
    expect(guard(signedIn({ business: true }), 'account', 'en', '/en/account')).toEqual({ kind: 'allow' });
  });
});

describe('safeReturnPath', () => {
  it('accepts only a page of this site in the same language', () => {
    expect(safeReturnPath('/en/account', 'en')).toBe('/en/account');
    expect(safeReturnPath('/en/workspace/listings?page=2', 'en')).toBe('/en/workspace/listings?page=2');
    for (const value of [null, '', 'https://evil.example/en', '//evil.example/en', '/\\evil.example', '/ar/account', '/en', '/en/sign-in', '/en/../x', 'javascript:alert(1)', '/en/account\n', '/en/a b']) {
      expect(safeReturnPath(value, 'en'), String(value)).toBeNull();
    }
  });
});

describe('noticeFrom', () => {
  it('knows only its own notices, never free text from the URL', () => {
    expect(noticeFrom('business-only')).toBe('businessOnly');
    expect(noticeFrom('switch-workspace')).toBe('switchWorkspace');
    expect(noticeFrom('<script>')).toBeNull();
    expect(noticeFrom(null)).toBeNull();
  });
});
