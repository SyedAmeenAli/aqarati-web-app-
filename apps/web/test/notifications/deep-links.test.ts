import { describe, expect, it } from 'vitest';
import { matchNotificationLink, readerRole, webRouteFor } from '../../src/features/notifications/deep-links';

const ID = '0192a1b2-c3d4-7e5f-8a6b-000000000aa1';
const UPPER = ID.toUpperCase();

describe('matchNotificationLink: the seven aqarati:// shapes of the API (as the mobile app)', () => {
  it.each([
    ['aqarati://verification', { kind: 'verification', id: null }],
    [`aqarati://workspace/listings/${ID}`, { kind: 'listing', id: ID }],
    [`aqarati://viewings/${ID}`, { kind: 'viewing', id: ID }],
    [`aqarati://bookings/${ID}`, { kind: 'booking', id: ID }],
    [`aqarati://engagements/${ID}`, { kind: 'engagement', id: ID }],
    [`aqarati://reviews/${ID}`, { kind: 'review', id: ID }],
    [`aqarati://workspace/projects/${ID}`, { kind: 'project', id: ID }],
  ])('%s', (link, expected) => {
    expect(matchNotificationLink(link)).toEqual(expected);
  });

  it('lower-cases the ID and ignores a trailing slash, the query and the fragment', () => {
    expect(matchNotificationLink(`aqarati://viewings/${UPPER}/`)).toEqual({ kind: 'viewing', id: ID });
    expect(matchNotificationLink(`aqarati://viewings/${ID}?x=1#y`)).toEqual({ kind: 'viewing', id: ID });
    expect(matchNotificationLink('  aqarati://verification  ')).toEqual({ kind: 'verification', id: null });
  });

  it.each([
    null,
    undefined,
    '',
    'https://example.test/viewings/x',
    'javascript:alert(1)',
    'aqarati:verification',
    'aqarati://evil.example@verification',
    'aqarati://verification:8080',
    'aqarati://verification/extra',
    'aqarati://viewings',
    'aqarati://viewings/not-a-uuid',
    `aqarati://viewings/${ID}/more`,
    `aqarati://viewings/..%2F${ID}`,
    `aqarati://viewings%2F${ID}`,
    `aqarati://workspace/${ID}`,
    `aqarati://unknown/${ID}`,
    `AQARATI://viewings/${ID}x`,
  ])('refuses %s', (link) => {
    expect(matchNotificationLink(link)).toBeNull();
  });
});

describe('webRouteFor: the web route of a notification link', () => {
  it.each([
    ['aqarati://verification', null, '/en/verification'],
    [`aqarati://workspace/listings/${ID}`, null, `/en/workspace/listings/${ID}`],
    [`aqarati://viewings/${ID}`, null, `/en/viewings/${ID}`],
    [`aqarati://bookings/${ID}`, null, `/en/bookings/${ID}`],
    [`aqarati://engagements/${ID}`, null, `/en/engagements/${ID}`],
    [`aqarati://engagements/${ID}`, 'agent', `/en/engagements/${ID}`],
    [`aqarati://engagements/${ID}`, 'professional', '/en/workspace/engagements'],
    [`aqarati://reviews/${ID}`, null, `/en/reviews/${ID}`],
    [`aqarati://reviews/${ID}`, 'agent', '/en/workspace/reviews'],
    [`aqarati://reviews/${ID}`, 'professional', '/en/workspace/reviews'],
    [`aqarati://reviews/${ID}`, 'provider', '/en/notifications'],
    [`aqarati://engagements/${ID}`, 'provider', `/en/engagements/${ID}`],
    [`aqarati://workspace/projects/${ID}`, null, `/en/workspace/projects/${ID}`],
  ] as const)('%s for %s -> %s', (link, role, route) => {
    expect(webRouteFor(link, 'en', role)).toBe(route);
  });

  it('keeps the page language', () => {
    expect(webRouteFor(`aqarati://viewings/${ID}`, 'ar', null)).toBe(`/ar/viewings/${ID}`);
  });

  it('opens the notifications page for no link, an unknown link or one that is not ours', () => {
    for (const link of [null, 'https://evil.example/x', 'aqarati://unknown', '//evil.example']) {
      expect(webRouteFor(link, 'en', null)).toBe('/en/notifications');
    }
  });
});

describe('readerRole', () => {
  const me = (grants: { role: string; role_subtype: string | null; state: string }[], workspace = { kind: 'business', business_available: true }) =>
    ({ role_grants: grants.map((grant, i) => ({ id: `g${i}`, rejection_reason: null, organization_id: null, ...grant })), workspace }) as never;

  it('is professional, then agent or broker, then maintenance provider, as the app; owners and buyers none', () => {
    expect(readerRole(me([]))).toBeNull();
    expect(readerRole(me([{ role: 'professional', role_subtype: 'construction', state: 'approved' }]))).toBe('professional');
    expect(readerRole(me([{ role: 'seller', role_subtype: 'agent', state: 'approved' }]))).toBe('agent');
    expect(readerRole(me([{ role: 'seller', role_subtype: 'aqarati_broker', state: 'approved' }]))).toBe('agent');
    expect(readerRole(me([{ role: 'seller', role_subtype: 'agent', state: 'pending_verification' }]))).toBeNull();
    expect(readerRole(me([{ role: 'seller', role_subtype: 'owner', state: 'approved' }]))).toBeNull();
    expect(readerRole(me([{ role: 'provider', role_subtype: null, state: 'approved' }]))).toBe('provider');
    expect(
      readerRole(me([{ role: 'provider', role_subtype: null, state: 'approved' }, { role: 'seller', role_subtype: 'agent', state: 'approved' }])),
    ).toBe('agent');
  });

  it('is none without the business workspace (as the app)', () => {
    const grants = [{ role: 'seller', role_subtype: 'agent', state: 'approved' }];
    expect(readerRole(me(grants, { kind: 'buyer', business_available: true }))).toBeNull();
    expect(readerRole(me(grants, { kind: 'business', business_available: false }))).toBeNull();
  });
});
