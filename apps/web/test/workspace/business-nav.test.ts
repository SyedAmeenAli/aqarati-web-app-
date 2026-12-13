import { describe, expect, it } from 'vitest';
import { navFor } from '../../src/features/workspace/nav';
import { brokerGrant, profileOrganization, providerOrganization } from '../../src/features/workspace/business';

type Grant = { role: string; role_subtype: string | null; state: string; organization_id?: string | null };
const ORG = '0192a1b2-c3d4-7e5f-8a6b-000000007001';
const SERVICE_ORG = '0192a1b2-c3d4-7e5f-8a6b-000000007009';
const me = (grants: Grant[], organizations: { id: string; member_role: string }[] = []) =>
  ({
    role_grants: grants.map((grant, i) => ({ id: `g${i}`, rejection_reason: null, organization_id: null, ...grant })),
    workspace: { kind: 'business', business_available: true },
    organizations: organizations.map((org) => ({ name: 'Sample Co', state: 'approved', ...org })),
  }) as never;

const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe('workspace navigation of the business pages (W6 part 3)', () => {
  it('a development company gets projects, engagements and its profile', () => {
    expect(ids(navFor(me([{ role: 'professional', role_subtype: 'development', state: 'approved' }])))).toEqual(['projects', 'engagements', 'profile']);
  });

  it('a construction firm never sees Projects (development companies only, as the app)', () => {
    expect(ids(navFor(me([{ role: 'professional', role_subtype: 'construction', state: 'approved' }])))).toEqual(['engagements', 'profile']);
  });

  it('a maintenance provider gets its bookings and its profile (categories and service area)', () => {
    expect(ids(navFor(me([{ role: 'provider', role_subtype: null, state: 'approved' }])))).toEqual(['bookings', 'profile']);
  });

  it('an agent keeps only Listings', () => {
    expect(ids(navFor(me([{ role: 'seller', role_subtype: 'agent', state: 'approved' }])))).toEqual(['listings']);
  });

  it('a provider grant that is not approved gives nothing', () => {
    expect(navFor(me([{ role: 'provider', role_subtype: null, state: 'pending_verification' }]))).toEqual([]);
  });
});

describe('profileOrganization: the company of the approved business grant', () => {
  it('is the organisation of an approved professional or provider grant, with whether the caller owns it', () => {
    const owner = me([{ role: 'professional', role_subtype: 'development', state: 'approved', organization_id: ORG }], [{ id: ORG, member_role: 'owner' }]);
    expect(profileOrganization(owner)).toEqual({ id: ORG, owner: true });
    const member = me([{ role: 'provider', role_subtype: null, state: 'approved', organization_id: ORG }], [{ id: ORG, member_role: 'member' }]);
    expect(profileOrganization(member)).toEqual({ id: ORG, owner: false });
  });

  it('is null without an approved grant holding an organisation the caller belongs to', () => {
    expect(profileOrganization(me([{ role: 'professional', role_subtype: 'development', state: 'pending_verification', organization_id: ORG }], [{ id: ORG, member_role: 'owner' }]))).toBeNull();
    expect(profileOrganization(me([{ role: 'professional', role_subtype: 'development', state: 'approved', organization_id: ORG }]))).toBeNull();
    expect(profileOrganization(me([{ role: 'seller', role_subtype: 'agent', state: 'approved', organization_id: ORG }], [{ id: ORG, member_role: 'owner' }]))).toBeNull();
  });
});

describe('a professional that is also a maintenance provider, with two companies', () => {
  // The provider grant comes first on purpose: the order of the grants decides nothing.
  const both = me(
    [
      { role: 'provider', role_subtype: null, state: 'approved', organization_id: SERVICE_ORG },
      { role: 'professional', role_subtype: 'construction', state: 'approved', organization_id: ORG },
    ],
    [
      { id: ORG, member_role: 'owner' },
      { id: SERVICE_ORG, member_role: 'member' },
    ],
  );

  it('the profile shows the professional company', () => {
    expect(profileOrganization(both)).toEqual({ id: ORG, owner: true });
  });

  it('categories and service area belong to the provider company, with its own ownership', () => {
    expect(providerOrganization(both)).toEqual({ id: SERVICE_ORG, owner: false });
  });

  it('a professional alone has no provider company; a provider alone is its own profile', () => {
    expect(providerOrganization(me([{ role: 'professional', role_subtype: 'construction', state: 'approved', organization_id: ORG }], [{ id: ORG, member_role: 'owner' }]))).toBeNull();
    const provider = me([{ role: 'provider', role_subtype: null, state: 'approved', organization_id: SERVICE_ORG }], [{ id: SERVICE_ORG, member_role: 'owner' }]);
    expect(profileOrganization(provider)).toEqual(providerOrganization(provider));
  });

  it('a provider grant that is not approved gives no provider company', () => {
    expect(providerOrganization(me([{ role: 'provider', role_subtype: null, state: 'suspended', organization_id: SERVICE_ORG }], [{ id: SERVICE_ORG, member_role: 'owner' }]))).toBeNull();
  });
});

describe('brokerGrant: an Aqarati Broker sees its badge and public page', () => {
  it('is the approved Aqarati Broker grant (its ID is the public broker page)', () => {
    expect(brokerGrant(me([{ role: 'seller', role_subtype: 'aqarati_broker', state: 'approved' }]))).toBe('g0');
  });

  it('is null for an agent or a broker grant that is not approved', () => {
    expect(brokerGrant(me([{ role: 'seller', role_subtype: 'agent', state: 'approved' }]))).toBeNull();
    expect(brokerGrant(me([{ role: 'seller', role_subtype: 'aqarati_broker', state: 'suspended' }]))).toBeNull();
  });
});
