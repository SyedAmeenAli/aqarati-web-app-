import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { components } from '../../src/api/generated/openapi';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));

const { ListingBadges } = await import('../../src/features/properties/ListingBadges');
const { PropertyResults } = await import('../../src/features/properties/PropertyResults');

type Item = components['schemas']['PropertyListItem'];
const LOCALES = { en, ar } as const;

const badgeTexts = (locale: 'en' | 'ar') => {
  const m = LOCALES[locale];
  return { verified: m.listing.verifiedListing, broker: m.listing.brokerListing, ebroker: m.listing.ebroker, featured: m.cards.featured };
};

const renderBadges = (detail: { badges: Item['badges']; listed_via: 'agent' | 'ebroker' | 'aqarati_broker'; featured: boolean }, locale: 'en' | 'ar' = 'en') =>
  renderToStaticMarkup(createElement(ListingBadges, { detail, texts: badgeTexts(locale) }));

describe('Featured badge on the listing detail', () => {
  it('shows the Featured badge when the listing is featured, in English and Arabic', () => {
    for (const locale of ['en', 'ar'] as const) {
      const html = renderBadges({ badges: ['verified'], listed_via: 'agent', featured: true }, locale);
      expect(html).toContain(`<span class="badge badge--featured">${LOCALES[locale].cards.featured}</span>`);
    }
  });

  it('shows no Featured badge when the listing is not featured', () => {
    const html = renderBadges({ badges: ['verified'], listed_via: 'agent', featured: false });
    expect(html).not.toContain(en.cards.featured);
    expect(html).toContain(`<span class="badge badge--verified">${en.listing.verifiedListing}</span>`);
  });

  it('shows a featured listing with no other badge', () => {
    const html = renderBadges({ badges: [], listed_via: 'agent', featured: true });
    expect(html).toContain('class="listing__badges"');
    expect(html).toContain(en.cards.featured);
  });

  it('renders nothing for a listing with no badge at all', () => {
    expect(renderBadges({ badges: [], listed_via: 'agent', featured: false })).toBe('');
  });

  it('keeps the existing badges and their order: Verified, Aqarati Broker, eBroker, then Featured', () => {
    const html = renderBadges({ badges: ['verified', 'aqarati_broker'], listed_via: 'ebroker', featured: true });
    const order = [en.listing.verifiedListing, en.listing.brokerListing, en.listing.ebroker, en.cards.featured].map((text) => html.indexOf(`>${text}<`));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

const item = (n: number, listedAt: string, featured: boolean): Item =>
  ({
    id: `0192f3a1-7b2c-7d4e-9f10-${String(800 + n).padStart(12, '0')}`,
    title: `Listing ${n}`,
    price: '1000.000',
    currency: 'OMR',
    category: 'residential',
    listing_type: 'buy',
    property_type: 'villa',
    location: { governorate: { id: '0192a1b2-c3d4-7e5f-8a6b-000000000010', name_en: 'Muscat', name_ar: 'مسقط' }, wilayat: null, area: null },
    point: { lat: 23.6, lng: 58.4 },
    cover_image_url: null,
    badges: [],
    beds: null,
    baths: null,
    area_sqm: null,
    land_sqm: null,
    listed_at: listedAt,
    slug: `listing-${n}`,
    featured,
    featured_until: featured ? '2026-12-31T00:00:00Z' : null,
  }) as unknown as Item;

describe('Results keep the order the API sent', () => {
  it('lists featured listings first exactly as the API put them, never re-sorted by date', () => {
    // The API's default sort: up to three featured listings first, then the rest by date.
    const first = [item(3, '2026-10-01T00:00:00Z', true), item(1, '2026-11-20T00:00:00Z', false), item(2, '2026-11-10T00:00:00Z', false)];
    const html = renderToStaticMarkup(
      createElement(PropertyResults, {
        locale: 'en',
        search: {},
        first,
        nextCursor: null,
        truncated: false,
        config: { apiBaseUrl: null, buildId: 'test', firebase: null } as never,
        maps: null,
        texts: en.results,
        cardTexts: en.cards,
        resetHref: '/en/properties',
      }),
    );
    const at = ['Listing 3', 'Listing 1', 'Listing 2'].map((title) => html.indexOf(`>${title}<`));
    expect(at.every((n) => n >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(html.match(/badge--featured/g)).toHaveLength(1);
  });
});
