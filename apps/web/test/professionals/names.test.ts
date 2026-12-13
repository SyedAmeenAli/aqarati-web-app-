import { describe, expect, it } from 'vitest';
import { orgCardItem } from '../../src/features/professionals/cards';
import { organizationJsonLd, projectJsonLd } from '../../src/features/professionals/json-ld';
import { profile, project } from './fixtures';

const dirty = 'Gulf Builders call 91234567';

describe('names shown on the pages are free text too', () => {
  it('hides contact data in a firm name on a directory card', () => {
    const card = { ...profile, rating_avg: 4, rating_count: 2 };
    const item = orgCardItem({ ...card, name: dirty } as never, 'en', { typeLines: { construction: 'x', development: 'x', architecture: 'x', interior_exterior: 'x' }, serviceTypes: { interior: 'x', exterior: 'x', both: 'x' } } as never, null);
    expect(item.name).not.toContain('91234567');
    expect(item.name).toContain('Gulf Builders');
  });

  it('hides it in the structured data of a firm, a project and its developer', () => {
    expect(organizationJsonLd({ ...profile, name: dirty }, 'en', '/x', null).name).not.toContain('91234567');
    const ld = projectJsonLd({ ...project, name: dirty, professional: { ...project.professional, name: dirty } }, 'en', '/x', '/y') as { name: string; brand: { name: string } };
    expect(ld.name).not.toContain('91234567');
    expect(ld.brand.name).not.toContain('91234567');
  });
});
