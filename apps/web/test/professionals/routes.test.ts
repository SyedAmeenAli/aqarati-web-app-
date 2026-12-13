import { describe, expect, it } from 'vitest';
import { canonicalDetailPath, detailRoute, detailSlugRedirect, isDirectoryId } from '../../src/features/professionals/routes';
import { ORG_ID, PROJECT_ID } from './fixtures';

describe('professional and project URLs', () => {
  it('reads the parts of a profile and a project URL, and nothing else', () => {
    expect(detailRoute(`/en/professionals/${ORG_ID}/gulf-builders`)).toEqual({ locale: 'en', section: 'professionals', id: ORG_ID, slug: ['gulf-builders'] });
    expect(detailRoute(`/ar/projects/${PROJECT_ID}`)).toEqual({ locale: 'ar', section: 'projects', id: PROJECT_ID, slug: [] });
    expect(detailRoute(`/en/projects/${PROJECT_ID}/a//b/`)).toEqual({ locale: 'en', section: 'projects', id: PROJECT_ID, slug: ['a', 'b'] });
    for (const path of ['/en/professionals', '/en/professionals/', '/en', `/fr/projects/${PROJECT_ID}`, `/en/properties/${ORG_ID}/x`, '/en/brokers/x/y']) {
      expect(detailRoute(path), path).toBeNull();
    }
  });

  it('accepts only the API id: a lower-case UUID', () => {
    expect(isDirectoryId(ORG_ID)).toBe(true);
    for (const value of [ORG_ID.toUpperCase(), '123', 'not-a-uuid', `${ORG_ID}x`, '../etc', '']) expect(isDirectoryId(value), value).toBe(false);
  });

  it('writes the canonical path with the API slug, or the id alone when the slug is missing or not in the contract pattern', () => {
    expect(canonicalDetailPath('professionals', 'en', ORG_ID, 'gulf-builders')).toBe(`/en/professionals/${ORG_ID}/gulf-builders`);
    expect(canonicalDetailPath('projects', 'ar', PROJECT_ID, 'bawshar-heights')).toBe(`/ar/projects/${PROJECT_ID}/bawshar-heights`);
    for (const slug of [undefined, '', 'Upper', 'a--b', 'a/b', '-a', 'x'.repeat(81)]) {
      expect(canonicalDetailPath('professionals', 'en', ORG_ID, slug), String(slug)).toBe(`/en/professionals/${ORG_ID}`);
    }
  });

  it('sends a wrong or missing slug to the canonical URL (301) and leaves the canonical URL alone', () => {
    const route = (slug: string[]) => ({ locale: 'en' as const, section: 'professionals' as const, id: ORG_ID, slug });
    expect(detailSlugRedirect(route(['gulf-builders']), 'gulf-builders')).toBeNull();
    expect(detailSlugRedirect(route(['old-name']), 'gulf-builders')).toBe(`/en/professionals/${ORG_ID}/gulf-builders`);
    expect(detailSlugRedirect(route([]), 'gulf-builders')).toBe(`/en/professionals/${ORG_ID}/gulf-builders`);
    expect(detailSlugRedirect(route(['gulf-builders', 'extra']), 'gulf-builders')).toBe(`/en/professionals/${ORG_ID}/gulf-builders`);
    expect(detailSlugRedirect(route([]), undefined)).toBeNull();
    expect(detailSlugRedirect(route(['old']), undefined)).toBe(`/en/professionals/${ORG_ID}`);
  });
});
