import { describe, expect, it } from 'vitest';
import { listMetadata } from '../../src/features/professionals/directory-metadata';
import { normalizeWilayat, parseProviderQuery, providerApiQuery, providerHref, providersHref } from '../../src/features/maintenance/providers';
import { BAWSHAR, PROVIDER_ID, SALALAH, tree } from './fixtures';

describe('provider list query', () => {
  it('reads a wilayat and a cursor; the bare category page is the only clean page', () => {
    expect(parseProviderQuery({})).toEqual({ query: {}, clean: true });
    expect(parseProviderQuery({ wilayat_id: '' })).toEqual({ query: {}, clean: true });
    expect(parseProviderQuery({ wilayat_id: BAWSHAR.id })).toEqual({ query: { wilayatId: BAWSHAR.id }, clean: false });
    expect(parseProviderQuery({ cursor: 'o12' })).toEqual({ query: { cursor: 'o12' }, clean: false });
  });

  it('drops malformed values and counts the page as not clean', () => {
    for (const search of [{ wilayat_id: 'x' }, { wilayat_id: BAWSHAR.id.toUpperCase() }, { cursor: 'a b' }, { wilayat_id: [BAWSHAR.id, BAWSHAR.id] }]) {
      const parsed = parseProviderQuery(search);
      expect(parsed.query, JSON.stringify(search)).toEqual({});
      expect(parsed.clean).toBe(false);
    }
  });

  it('drops a wilayat that is not in the location tree, and the cursor with it', () => {
    expect(normalizeWilayat({ wilayatId: SALALAH.id, cursor: 'o12' }, tree)).toEqual({ wilayatId: SALALAH.id, cursor: 'o12' });
    expect(normalizeWilayat({ wilayatId: '0192a1b2-c3d4-7e5f-8a6b-000000000099', cursor: 'o12' }, tree)).toEqual({});
    expect(normalizeWilayat({ wilayatId: BAWSHAR.id }, null)).toEqual({ wilayatId: BAWSHAR.id });
  });

  it('writes the page URL and the API query: the wilayat filter goes to the API, which lists only providers serving it', () => {
    expect(providersHref('en', 'plumber', {})).toBe('/en/maintenance/plumber');
    expect(providersHref('ar', 'plumber', { wilayatId: BAWSHAR.id, cursor: 'o12' })).toBe(`/ar/maintenance/plumber?wilayat_id=${BAWSHAR.id}`);
    expect(providerApiQuery('plumber', { wilayatId: BAWSHAR.id, cursor: 'o12' }, { limit: 12 })).toEqual({ category: 'plumber', wilayat_id: BAWSHAR.id, cursor: 'o12', limit: 12 });
    expect(providerApiQuery('pool', {}, { bbox: '52,17,59,25', limit: 50 })).toEqual({ category: 'pool', bbox: '52,17,59,25', limit: 50 });
    expect(providerHref({ id: PROVIDER_ID, slug: 'blue-pipe' }, 'en')).toBe(`/en/maintenance/providers/${PROVIDER_ID}/blue-pipe`);
  });
});

describe('list page metadata (category and broker pages)', () => {
  const base = { locale: 'en' as const, path: '/maintenance/plumber', href: (locale: 'en' | 'ar') => `/${locale}/maintenance/plumber`, title: 'Plumber providers', description: 'd', siteName: 'Aqarati' };
  const production = { APP_ENV: 'production' };

  it('indexes the clean page with its own canonical URL and hreflang', () => {
    const meta = listMetadata({ ...base, clean: true, env: production });
    expect(meta.robots).toBeUndefined();
    expect(meta.alternates).toEqual({ canonical: '/en/maintenance/plumber', languages: { en: '/en/maintenance/plumber', ar: '/ar/maintenance/plumber', 'x-default': '/en/maintenance/plumber' } });
  });

  it('marks a filtered or later page noindex, follow, canonical to the clean page', () => {
    const meta = listMetadata({ ...base, clean: false, env: production });
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.alternates?.canonical).toBe('/en/maintenance/plumber');
  });

  it('keeps everything noindex outside production', () => {
    expect(listMetadata({ ...base, clean: true, env: { APP_ENV: 'staging' } }).robots).toEqual({ index: false, follow: false });
  });
});
