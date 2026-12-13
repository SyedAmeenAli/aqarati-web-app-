import { describe, expect, it } from 'vitest';
import {
  apiQuery,
  bboxParam,
  directoryHref,
  isBbox,
  normalizeLocations,
  parseDirectoryQuery,
  tabHref,
} from '../../src/features/professionals/directory';
import { directoryMetadata } from '../../src/features/professionals/directory-metadata';

const G = '0192a1b2-c3d4-7e5f-8a6b-000000000010';
const W = '0192a1b2-c3d4-7e5f-8a6b-000000000020';
const A = '0192a1b2-c3d4-7e5f-8a6b-000000000021';
const OTHER_W = '0192a1b2-c3d4-7e5f-8a6b-000000000030';

// The contract's bbox pattern (apps/api/openapi/aqarati.v1.yaml, parameter Bbox).
const CONTRACT_BBOX =
  /^(?:51\.[5-9]\d{0,5}|5[2-9](?:\.\d{1,6})?|60(?:\.0{1,6})?),(?:16\.[5-9]\d{0,5}|1[7-9](?:\.\d{1,6})?|2[0-5](?:\.\d{1,6})?|26(?:\.[0-4]\d{0,5}|\.50{0,5})?),(?:51\.[5-9]\d{0,5}|5[2-9](?:\.\d{1,6})?|60(?:\.0{1,6})?),(?:16\.[5-9]\d{0,5}|1[7-9](?:\.\d{1,6})?|2[0-5](?:\.\d{1,6})?|26(?:\.[0-4]\d{0,5}|\.50{0,5})?)$/;

describe('parseDirectoryQuery', () => {
  it('defaults to the construction tab and counts it as a clean tab page', () => {
    expect(parseDirectoryQuery({})).toEqual({ query: { type: 'construction' }, clean: true });
    expect(parseDirectoryQuery({ type: 'architecture' })).toEqual({ query: { type: 'architecture' }, clean: true });
  });

  it('ignores empty form values and unrelated parameters (campaign links stay clean)', () => {
    expect(parseDirectoryQuery({ type: 'development', wilayat_id: '', governorate_id: '', utm_source: 'x' })).toEqual({
      query: { type: 'development' },
      clean: true,
    });
  });

  it('keeps valid filters and marks the page as not clean', () => {
    const parsed = parseDirectoryQuery({ type: 'interior_exterior', service_type: 'both', governorate_id: G, wilayat_id: W, area_id: A, cursor: 'abc_-=1' });
    expect(parsed).toEqual({
      query: { type: 'interior_exterior', serviceType: 'both', governorateId: G, wilayatId: W, areaId: A, cursor: 'abc_-=1' },
      clean: false,
    });
  });

  it('drops unknown or malformed values before they reach the API, and never throws', () => {
    for (const search of [
      { type: 'plumbing' },
      { type: ['construction', 'development'] },
      { service_type: 'interior' },
      { type: 'interior_exterior', service_type: 'all' },
      { governorate_id: 'not-a-uuid' },
      { wilayat_id: W.toUpperCase() },
      { area_id: "'; drop" },
      { cursor: 'a b' },
      { cursor: 'x'.repeat(513) },
    ]) {
      const parsed = parseDirectoryQuery(search);
      expect(parsed.clean, JSON.stringify(search)).toBe(false);
      expect(Object.values(parsed.query).every((value) => typeof value === 'string'), JSON.stringify(search)).toBe(true);
      expect(Object.keys(parsed.query).sort()).toEqual(['type']);
    }
    expect(parseDirectoryQuery({ type: 'plumbing' }).query.type).toBe('construction');
  });
});

describe('location filters against the location tree', () => {
  const tree = { governorates: [{ id: G, name_en: 'Muscat', name_ar: 'مسقط', wilayats: [{ id: W, name_en: 'Bawshar', name_ar: 'بوشر', areas: [{ id: A, name_en: 'Al Khuwair', name_ar: 'الخوير' }] }] }] };

  it('keeps a consistent governorate, wilayat and area', () => {
    const query = { type: 'construction' as const, governorateId: G, wilayatId: W, areaId: A };
    expect(normalizeLocations(query, tree)).toEqual(query);
  });

  it('drops ids that are not in the tree or not under their parent', () => {
    expect(normalizeLocations({ type: 'construction', wilayatId: OTHER_W }, tree)).toEqual({ type: 'construction' });
    expect(normalizeLocations({ type: 'construction', governorateId: G, areaId: A }, tree)).toEqual({ type: 'construction', governorateId: G });
    expect(normalizeLocations({ type: 'construction', governorateId: OTHER_W }, tree)).toEqual({ type: 'construction' });
  });

  it('drops the cursor together with a place id that had to be corrected, and keeps it otherwise', () => {
    expect(normalizeLocations({ type: 'construction', wilayatId: OTHER_W, cursor: 'o12' }, tree)).toEqual({ type: 'construction' });
    const same = { type: 'construction' as const, governorateId: G, cursor: 'o12' };
    expect(normalizeLocations(same, tree)).toEqual(same);
  });

  it('keeps the query as it is when the tree is not available', () => {
    const query = { type: 'construction' as const, wilayatId: W };
    expect(normalizeLocations(query, null)).toEqual(query);
  });
});

describe('links and API query', () => {
  it('builds the directory URL with only known values, in a fixed order', () => {
    expect(directoryHref('en', { type: 'architecture' })).toBe('/en/professionals?type=architecture');
    expect(directoryHref('ar', { type: 'interior_exterior', serviceType: 'exterior', wilayatId: W })).toBe(`/ar/professionals?type=interior_exterior&service_type=exterior&wilayat_id=${W}`);
  });

  it('tab links keep the place filters and drop the service type and the cursor', () => {
    expect(tabHref('en', 'development', { type: 'interior_exterior', serviceType: 'both', governorateId: G, cursor: 'c' })).toBe(`/en/professionals?type=development&governorate_id=${G}`);
  });

  it('maps the query to the API parameters, with bbox and limit when given', () => {
    expect(apiQuery({ type: 'construction', wilayatId: W, cursor: 'c1' })).toEqual({ type: 'construction', wilayat_id: W, cursor: 'c1' });
    expect(apiQuery({ type: 'interior_exterior', serviceType: 'both' }, { bbox: '51.5,16.5,60,26.5', limit: 50 })).toEqual({
      type: 'interior_exterior',
      service_type: 'both',
      bbox: '51.5,16.5,60,26.5',
      limit: 50,
    });
  });
});

describe('bbox', () => {
  it('turns the visible box into a value the contract accepts, clamped to Oman', () => {
    for (const box of [
      { west: 57.1234567, south: 23.1, east: 58.9, north: 24.55 },
      { west: 40, south: 10, east: 70, north: 40 },
      { west: 51.5, south: 16.5, east: 60, north: 26.5 },
    ]) {
      const value = bboxParam(box)!;
      expect(value, JSON.stringify(box)).toMatch(CONTRACT_BBOX);
      expect(isBbox(value)).toBe(true);
    }
    expect(bboxParam({ west: 40, south: 10, east: 70, north: 40 })).toBe('51.5,16.5,60,26.5');
    expect(bboxParam({ west: 57.1234567, south: 23.1, east: 58.9, north: 24.55 })).toBe('57.123457,23.1,58.9,24.55');
  });

  it('gives nothing for an empty or inverted box or one outside Oman', () => {
    expect(bboxParam({ west: 58, south: 23, east: 58, north: 24 })).toBeNull();
    expect(bboxParam({ west: 59, south: 23, east: 58, north: 24 })).toBeNull();
    expect(bboxParam({ west: 10, south: 23, east: 20, north: 24 })).toBeNull();
    expect(bboxParam({ west: Number.NaN, south: 23, east: 58, north: 24 })).toBeNull();
  });

  it('checks a value against the box rules', () => {
    expect(isBbox('51.5,16.5,60,26.5')).toBe(true);
    for (const value of ['', '1,2,3,4', '51.5,16.5,60,26.6', '58,23,57,24', '58, 23, 59, 24', '58,23,59']) expect(isBbox(value), value).toBe(false);
  });
});

describe('indexing rule', () => {
  const base = { locale: 'en' as const, title: 'T', description: 'D', siteName: 'S' };
  const production = { APP_ENV: 'production' };

  it('lets a type tab page be indexed, with the tab as its canonical URL and language alternates', () => {
    const meta = directoryMetadata({ ...base, parsed: parseDirectoryQuery({ type: 'architecture' }), env: production });
    expect(meta.robots).toBeUndefined();
    expect(meta.alternates).toEqual({
      canonical: '/en/professionals?type=architecture',
      languages: { en: '/en/professionals?type=architecture', ar: '/ar/professionals?type=architecture', 'x-default': '/en/professionals?type=architecture' },
    });
    expect(directoryMetadata({ ...base, parsed: parseDirectoryQuery({}), env: production }).robots).toBeUndefined();
  });

  it('marks every other combination noindex, follow, canonical to its tab', () => {
    for (const search of [{ wilayat_id: W }, { type: 'interior_exterior', service_type: 'both' }, { cursor: 'abc' }, { type: 'nope' }, { governorate_id: 'bad' }]) {
      const meta = directoryMetadata({ ...base, parsed: parseDirectoryQuery(search), env: production });
      expect(meta.robots, JSON.stringify(search)).toEqual({ index: false, follow: true });
      expect(String(meta.alternates?.canonical)).toMatch(/^\/en\/professionals\?type=[a-z_]+$/);
    }
  });

  it('keeps everything noindex outside production', () => {
    expect(directoryMetadata({ ...base, parsed: parseDirectoryQuery({ type: 'construction' }), env: { APP_ENV: 'staging' } }).robots).toEqual({ index: false, follow: false });
  });
});
