import { describe, expect, it } from 'vitest';
import { homeView } from '../../src/features/home/model';

type Grant = { role: string; role_subtype: string | null; state: string };
const me = (grants: Grant[] = [], first = 'Sample') =>
  ({
    user: { first_name: first, last_name: 'Buyer', email: 'x@example.test', phone: null },
    roles: ['buyer'],
    role_grants: grants.map((grant, i) => ({ id: `0192a1b2-c3d4-7e5f-8a6b-00000000000${i}`, rejection_reason: null, organization_id: null, ...grant })),
    workspace: { kind: grants.length ? 'business' : 'buyer', business_available: grants.some((grant) => grant.state === 'approved') },
    organizations: [],
  }) as never;

const ALL_ON = { properties: true, development_building: true, aqarati_broker: true, maintenance: true, loan_calculator: true };

describe('homeView: the zones of the signed-in home, per role (as the app)', () => {
  it('a buyer: greeting, the four buyer shortcuts, no verification and no business zone', () => {
    const view = homeView(me(), ALL_ON);
    expect(view.firstName).toBe('Sample');
    expect(view.shortcuts).toEqual(['properties', 'development', 'maintenance', 'loanCalculator']);
    expect(view.banners).toEqual([]);
    expect(view.business).toBeNull();
  });

  it('an approved agent: the business zone with the workspace and the approved role', () => {
    const view = homeView(me([{ role: 'seller', role_subtype: 'agent', state: 'approved' }]), ALL_ON);
    expect(view.business).toEqual({ workspace: true, roles: ['agent'] });
    expect(view.banners).toEqual([]);
  });

  it('an owner (no workspace role): approved role shown, no workspace link', () => {
    const view = homeView(me([{ role: 'seller', role_subtype: 'owner', state: 'approved' }]), ALL_ON);
    expect(view.business).toEqual({ workspace: false, roles: ['owner'] });
  });

  it('a business grant not approved: one banner per grant, the most important first; none for buyer or admin grants', () => {
    const view = homeView(
      me([
        { role: 'seller', role_subtype: 'agent', state: 'draft' },
        { role: 'professional', role_subtype: 'construction', state: 'pending_verification' },
        { role: 'professional', role_subtype: 'development', state: 'suspended' },
        { role: 'seller', role_subtype: 'owner', state: 'resubmission_required' },
        { role: 'provider', role_subtype: null, state: 'rejected' },
        { role: 'buyer', role_subtype: null, state: 'pending_verification' },
        { role: 'admin', role_subtype: null, state: 'draft' },
      ]),
      ALL_ON,
    );
    expect(view.banners.map((banner) => [banner.subtype, banner.state])).toEqual([
      ['development', 'suspended'],
      ['owner', 'resubmission_required'],
      [null, 'rejected'],
      ['construction', 'pending_verification'],
      ['agent', 'draft'],
    ]);
    expect(view.business).toBeNull();
  });

  it('leaves out the shortcuts of modules that are switched off, and shows none until the flags arrive (as the app)', () => {
    expect(homeView(me(), { ...ALL_ON, maintenance: false, loan_calculator: false }).shortcuts).toEqual(['properties', 'development']);
    expect(homeView(me(), null).shortcuts).toEqual([]);
    expect(homeView(me(), undefined).shortcuts).toEqual([]);
  });

  it('holds no email, phone or last name', () => {
    expect(JSON.stringify(homeView(me(), ALL_ON))).not.toMatch(/example\.test|Buyer"/);
  });
});
