'use client';

import { useState } from 'react';
import type { components } from '../../api/generated/openapi';
import { Price } from '../../components/public/Price';
import { formatCount } from '../../lib/format';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { filterUnits, unitFilterOptions, type UnitFilter } from './units';

type Unit = components['schemas']['Unit'];
type UnitType = Unit['unit_type'];
type UnitStatus = Unit['status'];
type Texts = Messages['professionals'];

const count = (value: number | null, locale: Locale) => (value === null ? '–' : formatCount(value, locale));

/**
 * A developer project's units (T350, at most 500): a table with filters by type and status that work on the page,
 * without another call. Nothing when the project has none.
 */
export function UnitsTable({ units, locale, texts }: { units: readonly Unit[]; locale: Locale; texts: Texts }) {
  const [filter, setFilter] = useState<UnitFilter>({});
  if (units.length === 0) return null;
  const options = unitFilterOptions(units);
  const shown = filterUnits(units, filter);
  return (
    <section className="project__section" aria-labelledby="units-title">
      <h2 id="units-title">{texts.units}</h2>
      <div className="filters filters--inline">
        <div className="field">
          <label htmlFor="units-type">{texts.unitType}</label>
          <select id="units-type" value={filter.type ?? ''} onChange={(event) => setFilter((f) => ({ ...f, type: (event.target.value || undefined) as UnitType | undefined }))}>
            <option value="">{texts.allTypes}</option>
            {options.types.map((type) => (
              <option key={type} value={type}>
                {texts.unitTypes[type]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="units-status">{texts.unitStatus}</label>
          <select id="units-status" value={filter.status ?? ''} onChange={(event) => setFilter((f) => ({ ...f, status: (event.target.value || undefined) as UnitStatus | undefined }))}>
            <option value="">{texts.anyStatus}</option>
            {options.statuses.map((status) => (
              <option key={status} value={status}>
                {texts.unitStatuses[status]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="units__count" aria-live="polite">
        {texts.unitsShown.replace('{count}', formatCount(shown.length, locale)).replace('{total}', formatCount(units.length, locale))}
      </p>
      <div className="units__scroll">
        <table className="units">
          <thead>
            <tr>
              {[texts.unitType, texts.unitLabel, texts.unitBeds, texts.unitBaths, texts.unitSize, texts.unitPrice, texts.unitStatus].map((heading) => (
                <th key={heading} scope="col">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((unit) => (
              <tr key={unit.id}>
                <td>{texts.unitTypes[unit.unit_type]}</td>
                <th scope="row">
                  <bdi>{unit.label}</bdi>
                </th>
                <td>{count(unit.bedrooms, locale)}</td>
                <td>{count(unit.bathrooms, locale)}</td>
                <td>{count(unit.size_m2, locale)}</td>
                <td>{unit.price_omr === null ? <span>{texts.onRequest}</span> : <Price amount={unit.price_omr} locale={locale} />}</td>
                <td>{texts.unitStatuses[unit.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
