import { describe, expect, it } from 'vitest';
import {
  canonicalListingPath,
  galleryImages,
  goneFromDetails,
  GONE_HEADER,
  goneHeaderValue,
  isListingId,
  isMediaUrl,
  listingRoute,
  parseGoneHeader,
  similarListingsHref,
  slugRedirect,
} from '../../src/features/properties/listing';

const ID = '0192f3a1-7b2c-7d4e-9f10-000000000101';

describe('listing id', () => {
  it('accepts a lower-case UUID only', () => {
    expect(isListingId(ID)).toBe(true);
    for (const value of ['', 'abc', '123', `${ID}x`, ID.toUpperCase(), '../me', `${ID}/x`, '0192f3a1-7b2c-7d4e-9f10-00000000010g']) {
      expect(isListingId(value), value).toBe(false);
    }
  });
});

describe('listing route', () => {
  it('reads /<locale>/properties/<id>[/<slug>...] and nothing else', () => {
    expect(listingRoute(`/en/properties/${ID}/villa`)).toEqual({ locale: 'en', id: ID, slug: ['villa'] });
    expect(listingRoute(`/ar/properties/${ID}`)).toEqual({ locale: 'ar', id: ID, slug: [] });
    expect(listingRoute(`/en/properties/${ID}/a/b`)).toEqual({ locale: 'en', id: ID, slug: ['a', 'b'] });
    expect(listingRoute(`/en/properties/${ID}/`)).toEqual({ locale: 'en', id: ID, slug: [] });
    expect(listingRoute('/en/properties')).toBeNull();
    expect(listingRoute('/fr/properties/x/y')).toBeNull();
    expect(listingRoute('/en/brokers/x/y')).toBeNull();
  });
});

describe('slug redirect rule', () => {
  it('keeps the canonical URL as it is', () => {
    expect(slugRedirect({ locale: 'en', id: ID, slug: ['four-bedroom-villa'] }, 'four-bedroom-villa')).toBeNull();
  });

  it('sends a wrong, missing or extra slug to the canonical URL', () => {
    const canonical = `/en/properties/${ID}/four-bedroom-villa`;
    expect(slugRedirect({ locale: 'en', id: ID, slug: ['old-title'] }, 'four-bedroom-villa')).toBe(canonical);
    expect(slugRedirect({ locale: 'en', id: ID, slug: [] }, 'four-bedroom-villa')).toBe(canonical);
    expect(slugRedirect({ locale: 'en', id: ID, slug: ['four-bedroom-villa', 'x'] }, 'four-bedroom-villa')).toBe(canonical);
    expect(slugRedirect({ locale: 'ar', id: ID, slug: ['FOUR-BEDROOM-VILLA'] }, 'four-bedroom-villa')).toBe(`/ar/properties/${ID}/four-bedroom-villa`);
  });

  it('uses the id alone when the API gives no slug or a slug outside the contract pattern', () => {
    expect(canonicalListingPath('en', ID, undefined)).toBe(`/en/properties/${ID}`);
    expect(canonicalListingPath('en', ID, 'Bad Slug/../x')).toBe(`/en/properties/${ID}`);
    expect(slugRedirect({ locale: 'en', id: ID, slug: [] }, undefined)).toBeNull();
    expect(slugRedirect({ locale: 'en', id: ID, slug: ['anything'] }, undefined)).toBe(`/en/properties/${ID}`);
  });
});

describe('404 / 410 mapping', () => {
  const expired = [
    { field: 'status', code: 'expired' },
    { field: 'category', code: 'residential' },
    { field: 'listing_type', code: 'rent' },
  ];

  it('is gone (410) for details status=expired, with its category and listing type', () => {
    expect(goneFromDetails(expired)).toEqual({ category: 'residential', listingType: 'rent' });
  });

  it('is plain not found (404) for empty details or any other status', () => {
    expect(goneFromDetails([])).toBeNull();
    expect(goneFromDetails([{ field: 'status', code: 'hidden' }])).toBeNull();
    expect(goneFromDetails(undefined)).toBeNull();
  });

  it('drops a category or listing type outside the contract enums (the links then leave it out)', () => {
    expect(
      goneFromDetails([
        { field: 'status', code: 'expired' },
        { field: 'category', code: '"><script>' },
        { field: 'listing_type', code: 'lease' },
      ]),
    ).toEqual({ category: null, listingType: null });
  });

  it('links similar listings by category and listing type, and the landing page', () => {
    expect(similarListingsHref('en', { category: 'commercial', listingType: 'buy' })).toBe('/en/properties?category=commercial&listing_type=buy');
    expect(similarListingsHref('ar', { category: null, listingType: 'rent' })).toBe('/ar/properties?listing_type=rent');
    expect(similarListingsHref('ar', { category: null, listingType: null })).toBe('/ar/properties');
  });

  it('passes the gone state to the page in one header that round-trips and refuses anything else', () => {
    expect(GONE_HEADER).toBe('x-aqarati-listing-gone');
    const gone = { category: 'industrial', listingType: 'invest' } as const;
    expect(parseGoneHeader(goneHeaderValue(gone))).toEqual(gone);
    expect(parseGoneHeader(goneHeaderValue({ category: null, listingType: null }))).toEqual({ category: null, listingType: null });
    expect(parseGoneHeader(null)).toBeNull();
    expect(parseGoneHeader('')).toBeNull();
    expect(parseGoneHeader('yes')).toBeNull();
    expect(parseGoneHeader('gone;category=x;listing_type=y')).toEqual({ category: null, listingType: null });
  });
});

describe('gallery images', () => {
  const base = 'https://media.example.test/public/staging/property/aaaa/bbbb';

  it('adds the w640 variant to the srcset when the photo is the w1280 variant', () => {
    expect(galleryImages([{ id: 'b', url: `${base}/w1280.webp`, width: 1280, height: 853, sort_order: 0 }])).toEqual([
      { id: 'b', src: `${base}/w1280.webp`, srcSet: `${base}/w640.webp 640w, ${base}/w1280.webp 1280w`, width: 1280, height: 853 },
    ]);
  });

  it('keeps any other URL as it is, sorts by sort_order and keeps https URLs only', () => {
    expect(
      galleryImages([
        { id: 'c', url: 'https://media.example.test/c.webp', width: 800, height: 600, sort_order: 2 },
        { id: 'x', url: 'javascript:alert(1)', width: 800, height: 600, sort_order: 0 },
        { id: 'a', url: 'https://media.example.test/a.webp', width: 800, height: 600, sort_order: 1 },
      ]).map((image) => [image.id, image.srcSet]),
    ).toEqual([
      ['a', undefined],
      ['c', undefined],
    ]);
  });
});

describe('media URLs', () => {
  const media = 'https://media.example.test';

  it('accepts https URLs on the media host only when MEDIA_PUBLIC_ORIGIN is set', () => {
    expect(isMediaUrl(`${media}/public/p/w1280.webp`, media)).toBe(true);
    expect(isMediaUrl('https://other.example.test/p/w1280.webp', media)).toBe(false);
    expect(isMediaUrl('https://media.example.test.evil.test/p.webp', media)).toBe(false);
    expect(isMediaUrl('https://other.example.test/p/w1280.webp', null)).toBe(true);
  });

  it('refuses other schemes and anything that could split a srcset or an attribute', () => {
    for (const url of ['http://media.example.test/p.webp', 'javascript:alert(1)', 'data:image/png;base64,AA', `${media}/a b.webp`, `${media}/a,b.webp`, `${media}/a".webp`, 'not a url']) {
      expect(isMediaUrl(url, null), url).toBe(false);
    }
  });

  it('keeps only media host photos in the gallery', () => {
    const photos = [
      { id: 'a', url: `${media}/a/w1280.webp`, width: 1280, height: 853, sort_order: 0 },
      { id: 'b', url: 'https://other.example.test/b/w1280.webp', width: 1280, height: 853, sort_order: 1 },
    ];
    expect(galleryImages(photos, media).map((image) => image.id)).toEqual(['a']);
  });
});
