import { describe, expect, it } from 'vitest';
import { apiQuery, directoryHref, normalizeService, parseDirectoryQuery, tabHref, typeChosen } from '../../src/features/professionals/directory';

const SERVICE = '0192f3a1-7b2c-7d4e-9f10-000000000981';
const OTHER = '0192f3a1-7b2c-7d4e-9f10-000000000982';

describe('Directory filter by service', () => {
  it('keeps service_id only once a type is picked', () => {
    expect(parseDirectoryQuery({ service_id: SERVICE }).query.serviceId).toBeUndefined();
    expect(typeChosen({ service_id: SERVICE })).toBe(false);
    expect(typeChosen({ type: 'unknown' })).toBe(false);
    expect(typeChosen({ type: 'construction', service_id: SERVICE })).toBe(true);
    const parsed = parseDirectoryQuery({ type: 'construction', service_id: SERVICE });
    expect(parsed.query.serviceId).toBe(SERVICE);
    expect(parsed.clean).toBe(false);
  });

  it('drops a service_id that is not an id', () => {
    const parsed = parseDirectoryQuery({ type: 'construction', service_id: 'villa' });
    expect(parsed.query.serviceId).toBeUndefined();
    expect(parsed.clean).toBe(false);
  });

  it('keeps the filter in the URL so it can be shared, and sends it to the API', () => {
    const query = parseDirectoryQuery({ type: 'construction', service_id: SERVICE }).query;
    expect(directoryHref('en', query)).toBe(`/en/professionals?type=construction&service_id=${SERVICE}`);
    expect(apiQuery(query)).toEqual({ type: 'construction', service_id: SERVICE });
  });

  it('clears service_id when the type changes', () => {
    const query = parseDirectoryQuery({ type: 'construction', service_id: SERVICE }).query;
    expect(tabHref('en', 'architecture', query)).toBe('/en/professionals?type=architecture');
  });

  it('drops a service that is not one of the type\'s services, and its cursor', () => {
    const query = { type: 'construction' as const, serviceId: OTHER, cursor: 'o12' };
    expect(normalizeService(query, [{ id: SERVICE }])).toEqual({ type: 'construction' });
    expect(normalizeService({ type: 'construction', serviceId: SERVICE }, [{ id: SERVICE }])).toEqual({ type: 'construction', serviceId: SERVICE });
    // Without the list (it could not be read) the query stays as it is.
    expect(normalizeService(query, null)).toEqual(query);
  });
});
