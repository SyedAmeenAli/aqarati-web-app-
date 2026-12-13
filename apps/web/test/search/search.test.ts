import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors';
import { searchItemHref, seeAllHref } from '../../src/features/search/links';
import { isSearchShortcut, parseTypes, queryState, SEARCH_MIN_LENGTH, searchFailure } from '../../src/features/search/search';
import { professionalLine, searchRobots } from '../../src/features/search/search';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';

describe('the query', () => {
  it('the minimum is the contract minLength of q (2)', () => {
    expect(SEARCH_MIN_LENGTH).toBe(2);
  });

  it('empty, or only spaces', () => {
    expect(queryState(null)).toEqual({ kind: 'empty' });
    expect(queryState('')).toEqual({ kind: 'empty' });
    expect(queryState('   ')).toEqual({ kind: 'empty' });
  });

  it('one character is too short, and the page says how many it needs', () => {
    expect(queryState('v')).toEqual({ kind: 'tooShort', min: 2 });
    expect(queryState('  ب  ')).toEqual({ kind: 'tooShort', min: 2 });
  });

  it('spaces are collapsed, as the API does', () => {
    expect(queryState('  villa   muscat ')).toEqual({ kind: 'ok', q: 'villa muscat' });
    expect(queryState('فيلا')).toEqual({ kind: 'ok', q: 'فيلا' });
  });

  it('at most 100 characters are sent', () => {
    const long = 'a'.repeat(150);
    expect(queryState(long)).toEqual({ kind: 'ok', q: 'a'.repeat(100) });
  });
});

describe('the types of the link', () => {
  it('all three when absent or when none is known', () => {
    expect(parseTypes(null)).toBeUndefined();
    expect(parseTypes('')).toBeUndefined();
    expect(parseTypes('cars,boats')).toBeUndefined();
  });

  it('known types in their order, once each; unknown ones dropped', () => {
    expect(parseTypes('providers')).toEqual(['providers']);
    expect(parseTypes('providers,properties,providers,cars')).toEqual(['properties', 'providers']);
    expect(parseTypes(' professionals , properties ')).toEqual(['properties', 'professionals']);
  });
});

describe('a failed search', () => {
  it('400 TOO_SHORT on query.q: too short, with the minimum', () => {
    const error = new ApiError('response', 400, 'VALIDATION_FAILED', 'x', 'r1', [{ field: 'query.q', code: 'TOO_SHORT' }]);
    expect(searchFailure(error)).toEqual({ kind: 'tooShort', min: 2 });
  });

  it('a detail on a field named only q is not the API too-short answer', () => {
    const error = new ApiError('response', 400, 'VALIDATION_FAILED', 'x', 'r4', [{ field: 'q', code: 'TOO_SHORT' }]);
    expect(searchFailure(error)).toEqual({ kind: 'error', requestId: 'r4' });
  });

  it('another 400 is an error with its request id', () => {
    const error = new ApiError('response', 400, 'VALIDATION_FAILED', 'x', 'r2', [{ field: 'types', code: 'INVALID' }]);
    expect(searchFailure(error)).toEqual({ kind: 'error', requestId: 'r2' });
  });

  it('429: the wait from Retry-After', () => {
    expect(searchFailure(new ApiError('response', 429, 'RATE_LIMITED', 'x', 'r3', [], 30))).toEqual({ kind: 'rateLimited', seconds: 30 });
    expect(searchFailure(new ApiError('response', 429, 'RATE_LIMITED', 'x', 'r3'))).toEqual({ kind: 'rateLimited', seconds: undefined });
  });

  it('no answer: an error without a request id', () => {
    expect(searchFailure(new ApiError('network', 0))).toEqual({ kind: 'error', requestId: undefined });
    expect(searchFailure(new Error('boom'))).toEqual({ kind: 'error', requestId: undefined });
  });
});

describe('links', () => {
  const ID = '0192f3a1-7b2c-7d4e-9f10-000000000101';

  it('each item opens its page in the same language', () => {
    expect(searchItemHref('en', 'properties', { id: ID })).toBe(`/en/properties/${ID}`);
    expect(searchItemHref('ar', 'professionals', { id: ID })).toBe(`/ar/professionals/${ID}`);
    expect(searchItemHref('en', 'providers', { id: ID })).toBe(`/en/maintenance/providers/${ID}`);
  });

  it('with its slug when the API gives one', () => {
    expect(searchItemHref('en', 'properties', { id: ID, slug: 'villa-muscat' })).toBe(`/en/properties/${ID}/villa-muscat`);
    expect(searchItemHref('ar', 'professionals', { id: ID, slug: 'example-builders' })).toBe(`/ar/professionals/${ID}/example-builders`);
    expect(searchItemHref('en', 'providers', { id: ID, slug: 'cool-air' })).toBe(`/en/maintenance/providers/${ID}/cool-air`);
  });

  it('See all opens the directory with the query', () => {
    expect(seeAllHref('en', 'properties', 'villa muscat')).toBe('/en/properties?q=villa+muscat');
    expect(seeAllHref('ar', 'professionals', 'فيلا')).toBe(`/ar/professionals?q=${encodeURIComponent('فيلا')}`);
    expect(seeAllHref('en', 'providers', 'a&b=c')).toBe('/en/maintenance?q=a%26b%3Dc');
  });
});

describe('the / shortcut', () => {
  const key = (init: Partial<{ key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: unknown }>) => ({
    key: '/',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    target: { tagName: 'BODY', isContentEditable: false },
    ...init,
  });

  it('focuses search from the page', () => {
    expect(isSearchShortcut(key({}))).toBe(true);
    expect(isSearchShortcut(key({ target: { tagName: 'A', isContentEditable: false } }))).toBe(true);
  });

  it('not while typing in a field', () => {
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
      expect(isSearchShortcut(key({ target: { tagName, isContentEditable: false } })), tagName).toBe(false);
    }
    expect(isSearchShortcut(key({ target: { tagName: 'DIV', isContentEditable: true } }))).toBe(false);
  });

  it('not with a modifier, and not for another key', () => {
    expect(isSearchShortcut(key({ ctrlKey: true }))).toBe(false);
    expect(isSearchShortcut(key({ metaKey: true }))).toBe(false);
    expect(isSearchShortcut(key({ altKey: true }))).toBe(false);
    expect(isSearchShortcut(key({ key: '?' }))).toBe(false);
    expect(isSearchShortcut(key({ target: null }))).toBe(true);
  });
});

describe('the line under a company', () => {
  it('its type in the page language', () => {
    expect(professionalLine('construction', en.search)).toBe('Construction company');
    expect(professionalLine('interior_exterior', ar.search)).toBe('تصميم داخلي وخارجي');
  });

  it('a type the API adds later: the generic label, never blank', () => {
    expect(professionalLine('landscaping', en.search)).toBe('Professional');
    expect(professionalLine('landscaping', ar.search)).toBe('مهني');
    expect(professionalLine('constructor', en.search)).toBe('Professional');
    expect(professionalLine('toString', en.search)).toBe('Professional');
  });
});

describe('robots of the search page', () => {
  it('production: never indexed, links followed', () => {
    expect(searchRobots({ APP_ENV: 'production' })).toEqual({ index: false, follow: true });
  });

  it('outside production: noindex and nofollow, as every other page there', () => {
    expect(searchRobots({ APP_ENV: 'staging' })).toEqual({ index: false, follow: false });
    expect(searchRobots({ APP_ENV: 'development' })).toEqual({ index: false, follow: false });
    expect(searchRobots({})).toEqual({ index: false, follow: false });
  });
});
