import type { Locale } from '../../lib/locale';
import { omit, searchHref, type PropertySearch } from './search';

export interface ActiveChip {
  key: keyof PropertySearch;
  label: string;
}

/** The filters in force as removable chips above the results: each one links to the same search without it. */
export function ActiveFilters({ locale, search, chips, clearLabel, resetHref, resetLabel }: { locale: Locale; search: PropertySearch; chips: ActiveChip[]; clearLabel: string; resetHref: string; resetLabel: string }) {
  if (chips.length === 0) return null;
  return (
    <ul className="active-filters" aria-label={clearLabel}>
      {chips.map(({ key, label }) => (
        <li key={key}>
          <a className="active-filters__chip" href={searchHref(locale, omit(search, [key, 'cursor']))} aria-label={`${label}, ${resetLabel}`}>
            <span>{label}</span>
            <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="m5 5 10 10M15 5 5 15" />
            </svg>
          </a>
        </li>
      ))}
      <li>
        <a className="active-filters__reset" href={resetHref}>
          {resetLabel}
        </a>
      </li>
    </ul>
  );
}
