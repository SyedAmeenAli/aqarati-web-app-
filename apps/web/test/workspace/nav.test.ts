import { describe, expect, it } from 'vitest';
import { activeNav, navFor, WORKSPACE_NAV } from '../../src/features/workspace/nav';

type Grant = { role: string; role_subtype: string | null; state: string };
const me = (grants: Grant[]) =>
  ({
    role_grants: grants.map((grant, i) => ({ id: `g${i}`, rejection_reason: null, organization_id: null, ...grant })),
    workspace: { kind: 'business', business_available: true },
  }) as never;

const ids = (items: { id: string }[]) => items.map((item) => item.id);

describe('workspace navigation: items per role and grant state, like the app', () => {
  it('an approved agent or Aqarati broker gets Listings', () => {
    expect(ids(navFor(me([{ role: 'seller', role_subtype: 'agent', state: 'approved' }])))).toEqual(['listings']);
    expect(ids(navFor(me([{ role: 'seller', role_subtype: 'aqarati_broker', state: 'approved' }])))).toEqual(['listings']);
  });

  it('a grant that is not approved gives nothing', () => {
    for (const state of ['draft', 'pending_verification', 'resubmission_required', 'rejected', 'suspended']) {
      expect(navFor(me([{ role: 'seller', role_subtype: 'agent', state }]))).toEqual([]);
    }
  });

  it('an owner, a buyer or a maintenance provider gets no listings tab', () => {
    expect(navFor(me([{ role: 'seller', role_subtype: 'owner', state: 'approved' }]))).toEqual([]);
    expect(navFor(me([{ role: 'buyer', role_subtype: null, state: 'approved' }]))).toEqual([]);
    expect(ids(navFor(me([{ role: 'provider', role_subtype: null, state: 'approved' }])))).not.toContain('listings');
  });

  it('pages not built yet stay out of the menu, so no item leads to a missing page', () => {
    const professional = me([{ role: 'professional', role_subtype: 'development', state: 'approved' }]);
    const built = WORKSPACE_NAV.filter((item) => item.ready).map((item) => item.id);
    expect(ids(navFor(professional)).every((id) => built.includes(id as never))).toBe(true);
  });

  it('declares every destination of the ticket, with its role rule, for the later pages', () => {
    expect(WORKSPACE_NAV.map((item) => item.id)).toEqual(['listings', 'projects', 'bookings', 'engagements', 'profile']);
    const development = me([{ role: 'professional', role_subtype: 'development', state: 'approved' }]);
    const shows = (id: string, who: never) => WORKSPACE_NAV.find((item) => item.id === id)!.shows(who);
    expect(shows('projects', development)).toBe(true);
    expect(shows('projects', me([{ role: 'professional', role_subtype: 'architecture', state: 'approved' }]))).toBe(false);
    expect(shows('bookings', me([{ role: 'provider', role_subtype: null, state: 'approved' }]))).toBe(true);
    expect(shows('engagements', development)).toBe(true);
    expect(shows('profile', development)).toBe(true);
    expect(shows('profile', me([{ role: 'seller', role_subtype: 'agent', state: 'approved' }]))).toBe(false);
  });

  it('marks the item of the page and of the pages below it', () => {
    const items = navFor(me([{ role: 'seller', role_subtype: 'agent', state: 'approved' }]));
    expect(activeNav(items, '/en/workspace/listings', 'en')).toBe('listings');
    expect(activeNav(items, '/ar/workspace/listings/0192a1b2-c3d4-7e5f-8a6b-000000000001/availability', 'ar')).toBe('listings');
    expect(activeNav(items, '/en/workspace/listingsx', 'en')).toBeNull();
    expect(activeNav(items, '/en/workspace', 'en')).toBeNull();
  });
});
