import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { components } from '../../src/api/generated/openapi';
import { projectJsonLd } from '../../src/features/professionals/json-ld';
import { UnitsTable } from '../../src/features/professionals/UnitsTable';
import { builderLabel, filterUnits, unitFilterOptions } from '../../src/features/professionals/units';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';
import { project } from './fixtures';

type Unit = components['schemas']['Unit'];

const unit = (n: number, unit_type: Unit['unit_type'], status: Unit['status'], price: string | null): Unit => ({
  id: `0192f3a1-7b2c-7d4e-9f10-${String(970 + n).padStart(12, '0')}`,
  unit_type,
  label: `A-${n}`,
  bedrooms: unit_type === 'plot' ? null : 2,
  bathrooms: unit_type === 'plot' ? null : 2,
  size_m2: 120.5,
  price_omr: price,
  status,
});

const UNITS = [unit(1, 'apartment', 'available', '65000.000'), unit(2, 'apartment', 'sold', null), unit(3, 'villa', 'reserved', '210000.000')];
const table = (units: Unit[], locale: 'en' | 'ar' = 'en') =>
  renderToStaticMarkup(createElement(UnitsTable, { units, locale, texts: (locale === 'ar' ? ar : en).professionals }));

describe('Project units', () => {
  it('are hidden when the project has none (a construction project always has none)', () => {
    expect(table([])).toBe('');
  });

  it('list every unit with type, label, beds, baths, size, price and status, in English and Arabic', () => {
    for (const locale of ['en', 'ar'] as const) {
      const t = (locale === 'ar' ? ar : en).professionals;
      const html = table(UNITS, locale);
      expect(html).toContain(`>${t.units}</h2>`);
      expect(html.match(/<tr/g)).toHaveLength(4);
      for (const heading of [t.unitType, t.unitLabel, t.unitBeds, t.unitBaths, t.unitSize, t.unitPrice, t.unitStatus]) expect(html).toContain(`>${heading}</th>`);
      expect(html).toContain(t.unitTypes.villa);
      expect(html).toContain(t.unitStatuses.reserved);
      expect(html).toContain('A-3');
    }
  });

  it('shows "On request" when the price is null', () => {
    expect(table([unit(2, 'apartment', 'sold', null)])).toContain(`>${en.professionals.onRequest}<`);
    expect(table([unit(2, 'apartment', 'sold', null)], 'ar')).toContain(`>${ar.professionals.onRequest}<`);
    expect(table([unit(1, 'apartment', 'available', '65000.000')])).not.toContain(en.professionals.onRequest);
  });

  it('filter by type and status on the page, without another call', () => {
    expect(filterUnits(UNITS, {}).map((u) => u.label)).toEqual(['A-1', 'A-2', 'A-3']);
    expect(filterUnits(UNITS, { type: 'apartment' }).map((u) => u.label)).toEqual(['A-1', 'A-2']);
    expect(filterUnits(UNITS, { status: 'sold' }).map((u) => u.label)).toEqual(['A-2']);
    expect(filterUnits(UNITS, { type: 'villa', status: 'sold' })).toEqual([]);
  });

  it('offer only the types and statuses the project has, in a fixed order', () => {
    expect(unitFilterOptions(UNITS)).toEqual({ types: ['apartment', 'villa'], statuses: ['available', 'reserved', 'sold'] });
  });
});

describe('Builder label', () => {
  it('says Built by for a construction company and Developed by for a developer', () => {
    expect(builderLabel('construction', en.professionals)).toBe(en.professionals.builtBy);
    expect(builderLabel('development', en.professionals)).toBe(en.professionals.developedBy);
    expect(builderLabel('construction', ar.professionals)).toBe(ar.professionals.builtBy);
  });

  it('keeps Developed by when the API does not say who owns the project', () => {
    expect(builderLabel(undefined, en.professionals)).toBe(en.professionals.developedBy);
  });
});

describe('Project JSON-LD with a construction company', () => {
  it('changes only in the builder\'s name', () => {
    const developer = projectJsonLd({ ...project, owner_type: 'development' }, 'en', '/en/projects/x/y', '/en/professionals/o/b', null);
    const builder = projectJsonLd({ ...project, owner_type: 'construction', professional: { ...project.professional, name: 'Gulf Builders 2' } }, 'en', '/en/projects/x/y', '/en/professionals/o/b', null);
    expect({ ...builder, brand: { ...(builder.brand as object), name: 'X' } }).toEqual({ ...developer, brand: { ...(developer.brand as object), name: 'X' } });
    expect((builder.brand as { name: string }).name).toBe('Gulf Builders 2');
  });
});
