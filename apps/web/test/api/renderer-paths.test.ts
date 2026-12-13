import { describe, expect, it } from 'vitest';
import { RENDERER_PATHS } from '../../src/api/server';

// The renderer (server components) may read exactly these public GET operations: a new one is added here on purpose.
const EXPECTED = [
  '/properties',
  '/properties/{property_id}',
  '/aqarati-brokers',
  '/aqarati-brokers/{broker_id}',
  '/professionals',
  '/professionals/{professional_id}',
  '/professionals/{professional_id}/projects',
  '/professionals/{professional_id}/reviews',
  '/professionals/{professional_id}/portfolio',
  '/projects/{project_id}',
  '/projects/{project_id}/units',
  '/maintenance/categories',
  '/maintenance/providers',
  '/maintenance/providers/{provider_id}',
  '/maintenance/providers/{provider_id}/reviews',
  '/sellers/{grant_id}/reviews',
  '/reference/locations',
  '/reference/professional-services',
  '/search',
  '/public/sitemap',
];

describe('Renderer allow-list', () => {
  it('holds exactly the expected public routes', () => {
    expect([...RENDERER_PATHS].sort()).toEqual([...EXPECTED].sort());
    expect(new Set(RENDERER_PATHS).size).toBe(RENDERER_PATHS.length);
  });
});
