import { describe, expect, it } from 'vitest';
import {
  appliedHref,
  apiSearchQuery,
  canonicalSearch,
  hasUnknownParameter,
  isIndexable,
  normalizePlaces,
  parsePrice,
  parseSearch,
  resetHref,
  searchHref,
  type PropertySearch,
} from '../../src/features/properties/search';
import { resultsMetadata } from '../../src/features/properties/results-metadata';

const G = '0192a1b2-c3d4-7e5f-8a6b-000000000010';
const W = '0192a1b2-c3d4-7e5f-8a6b-000000000020';
const A = '0192a1b2-c3d4-7e5f-8a6b-000000000021';
const OTHER = '0192a1b2-c3d4-7e5f-8a6b-000000000099';
const BROKER = '0192f3a1-7b2c-7d4e-9f10-000000000701';

const FULL: PropertySearch = {
  category: 'residential',
  listing_type: 'rent',
  property_type: 'villa',
  governorate_id: G,
  wilayat_id: W,
  area_id: A,
  price_min: '100.000',
  price_max: '2500.500',
  beds: 3,
  baths: 2,
  land_min: 400,
  build_min: 250,
  broker: true,
  broker_id: BROKER,
  sort: 'price_asc',
  cursor: 'o25',
  view: 'map',
};

const raw = (search: PropertySearch) => Object.fromEntries(new URLSearchParams(searchHref('en', search).split('?')[1] ?? ''));

describe('URL and filter state', () => {
  it('round-trips every parameter of GET /properties plus the view', () => {
    const parsed = parseSearch(raw(FULL));
    expect(parsed).toEqual({ search: FULL, changed: false });
    expect(searchHref('en', parsed.search)).toBe(
      `/en/properties?category=residential&listing_type=rent&property_type=villa&governorate_id=${G}&wilayat_id=${W}&area_id=${A}&price_min=100.000&price_max=2500.500&beds=3&baths=2&land_min=400&build_min=250&broker=true&broker_id=${BROKER}&sort=price_asc&view=map&cursor=o25`,
    );
    const map = { category: 'commercial', bbox: '57.5,23,59,24' } as const;
    expect(parseSearch(raw(map))).toEqual({ search: map, changed: false });
  });

  it('is the bare results page without parameters', () => {
    expect(parseSearch({})).toEqual({ search: {}, changed: false });
    expect(searchHref('ar', {})).toBe('/ar/properties');
  });

  it('gives the API the same names and values, without the view', () => {
    expect(apiSearchQuery({ category: 'residential', beds: 3, broker: false, view: 'map', cursor: 'o25' }, { limit: 25 })).toEqual({
      category: 'residential',
      beds: 3,
      broker: false,
      cursor: 'o25',
      limit: 25,
    });
  });

  it('asks the API for map pins without a cursor or a page size', () => {
    expect(apiSearchQuery({ listing_type: 'buy', bbox: '57.5,23,59,24' }, { limit: 25, cursor: 'o25' })).toEqual({ listing_type: 'buy', bbox: '57.5,23,59,24' });
  });
});

describe('parameter cleaning', () => {
  it('drops unknown parameters', () => {
    expect(parseSearch({ category: 'residential', utm_source: 'x', page: '2' })).toEqual({ search: { category: 'residential' }, changed: true });
  });

  it('tells a URL with a parameter it does not accept from one with only known names', () => {
    expect(hasUnknownParameter(new URLSearchParams('category=residential&utm_source=x'))).toBe(true);
    expect(hasUnknownParameter(new URLSearchParams('q=villa'))).toBe(true);
    expect(hasUnknownParameter(new URLSearchParams('category=boats&beds=99&bbox=1,2,3,4&cursor=o25&view=map&broker=true'))).toBe(false);
    expect(hasUnknownParameter(new URLSearchParams(''))).toBe(false);
  });

  it('drops invalid values and keeps the valid ones', () => {
    const cases: Record<string, string>[] = [
      { category: 'boats' },
      { listing_type: 'lease' },
      { property_type: 'castle' },
      { governorate_id: 'not-a-uuid' },
      { wilayat_id: G.toUpperCase() },
      { price_min: '0' },
      { price_min: '-5' },
      { price_max: '1e5' },
      { price_min: '1234567890' },
      { beds: '21' },
      { baths: '2.5' },
      { land_min: '0' },
      { build_min: 'big' },
      { bbox: '1,2,3,4' },
      { bbox: '58,23,57,24' },
      { broker: 'yes' },
      { broker_id: 'x' },
      { sort: 'oldest' },
      { cursor: 'a b' },
      { view: 'grid' },
    ];
    for (const values of cases) {
      expect(parseSearch({ ...values, category: values.category ?? 'residential' }), JSON.stringify(values)).toEqual({
        search: values.category ? {} : { category: 'residential' },
        changed: true,
      });
    }
  });

  it('drops empty values and repeated parameters', () => {
    expect(parseSearch({ category: 'residential', beds: '', listing_type: ['rent', 'buy'] })).toEqual({ search: { category: 'residential' }, changed: true });
  });

  it('rewrites prices and counts typed in either digit set to the API form', () => {
    expect(parseSearch({ price_min: '١٢٠٠', price_max: '۲٬۵۰۰٫۵', beds: '٣' })).toEqual({
      search: { price_min: '1200.000', price_max: '2500.500', beds: 3 },
      changed: true,
    });
  });

  it('drops a maximum price below the minimum, and a cursor with a map box', () => {
    expect(parseSearch({ price_min: '500.000', price_max: '100.000' })).toEqual({ search: { price_min: '500.000' }, changed: true });
    expect(parseSearch({ bbox: '57.5,23,59,24', cursor: 'o25' })).toEqual({ search: { bbox: '57.5,23,59,24' }, changed: true });
  });

  it('rewrites a box to its short form', () => {
    expect(parseSearch({ bbox: '57.50,23.000000,59,24' })).toEqual({ search: { bbox: '57.5,23,59,24' }, changed: true });
  });
});

describe('prices', () => {
  it('reads both digit sets, separators and up to three decimals', () => {
    expect(parsePrice('1200')).toBe('1200.000');
    expect(parsePrice(' 1,250.5 ')).toBe('1250.500');
    expect(parsePrice('٠٫٧٥')).toBe('0.750');
    expect(parsePrice('۹۹۹۹۹۹۹۹۹٫۹۹۹')).toBe('999999999.999');
    expect(parsePrice('007')).toBe('7.000');
  });

  it('refuses zero, negatives, more than three decimals and anything else', () => {
    for (const value of ['', '0', '0.000', '-1', '1.2345', '1e3', 'abc', '1.2.3', '1234567890']) expect(parsePrice(value), value).toBeNull();
  });
});

describe('places against the location tree', () => {
  const tree = { governorates: [{ id: G, name_en: 'Muscat', name_ar: 'مسقط', wilayats: [{ id: W, name_en: 'Bawshar', name_ar: 'بوشر', areas: [{ id: A, name_en: 'Al Khuwair', name_ar: 'الخوير' }] }] }] };

  it('keeps a consistent place', () => {
    const search: PropertySearch = { governorate_id: G, wilayat_id: W, area_id: A, cursor: 'o25' };
    expect(normalizePlaces(search, tree)).toEqual({ search, changed: false });
  });

  it('drops ids that are not in the tree or not under their parent, and the cursor with them', () => {
    expect(normalizePlaces({ governorate_id: OTHER, cursor: 'o25' }, tree)).toEqual({ search: {}, changed: true });
    expect(normalizePlaces({ governorate_id: G, wilayat_id: OTHER, area_id: A }, tree)).toEqual({ search: { governorate_id: G }, changed: true });
  });

  it('keeps the search as it is without a tree', () => {
    expect(normalizePlaces({ wilayat_id: OTHER }, null)).toEqual({ search: { wilayat_id: OTHER }, changed: false });
  });
});

describe('Apply and Reset', () => {
  it('builds the clean URL from the form, keeping the map box, the view and the broker', () => {
    const form = [
      ['category', 'residential'],
      ['listing_type', ''],
      ['price_min', '١٠٠'],
      ['beds', '2'],
      ['bbox', '52,17,53,18'],
    ] as [string, string][];
    expect(appliedHref('ar', form, { bbox: '57.5,23,59,24', view: 'map', broker_id: BROKER, cursor: 'o25', beds: 4 })).toBe(
      `/ar/properties?category=residential&price_min=100.000&beds=2&bbox=57.5%2C23%2C59%2C24&broker_id=${BROKER}&view=map`,
    );
  });

  it('resets to the category page, keeping the view', () => {
    expect(resetHref('en', FULL)).toBe('/en/properties?category=residential&listing_type=rent&view=map');
    expect(resetHref('en', { beds: 2 })).toBe('/en/properties');
  });
});

describe('indexing rule', () => {
  it('indexes category and / or listing type pages, optionally with a governorate', () => {
    for (const search of [{}, { category: 'residential' }, { listing_type: 'rent' }, { category: 'residential', listing_type: 'rent' }, { category: 'commercial', governorate_id: G }, { listing_type: 'buy', governorate_id: G }, { category: 'residential', view: 'list' }] as PropertySearch[]) {
      expect(isIndexable(search), JSON.stringify(search)).toBe(true);
      const self = { ...search };
      delete self.view;
      expect(canonicalSearch(search)).toEqual(self);
    }
  });

  it('does not index any other combination, a later page or the map view', () => {
    for (const search of [{ category: 'residential', listing_type: 'rent', beds: 3 }, { governorate_id: G }, { category: 'residential', cursor: 'o25' }, { category: 'residential', view: 'map' }, { sort: 'newest' }, { category: 'residential', governorate_id: G, wilayat_id: W }] as PropertySearch[]) {
      expect(isIndexable(search), JSON.stringify(search)).toBe(false);
    }
    expect(canonicalSearch({ category: 'residential', listing_type: 'rent', governorate_id: G, beds: 3, view: 'map' })).toEqual({ category: 'residential', listing_type: 'rent' });
  });
});

describe('results metadata', () => {
  const base = { locale: 'ar' as const, title: 'T', description: 'D', siteName: 'S' };
  const production = { APP_ENV: 'production' };

  it('lets an indexable page be indexed with itself as canonical and language alternates', () => {
    const meta = resultsMetadata({ ...base, search: { category: 'residential', listing_type: 'rent' }, env: production });
    expect(meta.robots).toBeUndefined();
    expect(meta.alternates).toEqual({
      canonical: '/ar/properties?category=residential&listing_type=rent',
      languages: { en: '/en/properties?category=residential&listing_type=rent', ar: '/ar/properties?category=residential&listing_type=rent', 'x-default': '/en/properties?category=residential&listing_type=rent' },
    });
  });

  it('marks a filtered page noindex, follow with the category page as canonical', () => {
    const meta = resultsMetadata({ ...base, search: { category: 'residential', listing_type: 'rent', beds: 3 }, env: production });
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.alternates?.canonical).toBe('/ar/properties?category=residential&listing_type=rent');
  });

  it('keeps every page noindex outside production', () => {
    expect(resultsMetadata({ ...base, search: { category: 'residential' }, env: { APP_ENV: 'staging' } }).robots).toEqual({ index: false, follow: false });
  });
});
