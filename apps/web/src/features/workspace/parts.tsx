'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { call } from '../../api/client';
import type { components } from '../../api/generated/openapi';
import type { Locale } from '../../lib/locale';
import { useSession } from '../../state/session';
import type { Tone } from './business';

// Small pieces shared by the business pages (W6 part 3): the query keys, the state chips, the filter chips in the
// URL, the load / error / empty states, and the public reference data (places and service categories).

export type Governorate = components['schemas']['LocationGovernorate'];
export type Category = components['schemas']['ServiceCategory'];

/** Keys: module first, then its filters. Held in the page's memory cache only, emptied on sign-out. */
export const businessKeys = {
  organization: (id: string) => ['organizations', id] as const,
  myProjects: ['projects', 'mine'] as const,
  myProject: (id: string) => ['projects', 'mine', 'one', id] as const,
  engagements: (filter: string) => ['engagements', 'professional', filter] as const,
  /** The company's side of one engagement: apart from the client's view (queryKeys.engagement, T324). */
  engagement: (id: string) => ['engagements', 'one', 'workspace', id] as const,
  bookings: (filter: string) => ['bookings', 'provider', filter] as const,
  /** The provider's side of one booking: apart from the requester's view (queryKeys.booking, T324). */
  booking: (id: string) => ['bookings', 'one', 'workspace', id] as const,
  locations: ['reference', 'locations'] as const,
  categories: ['reference', 'categories'] as const,
};

export const placeName = (place: { name_en: string; name_ar: string }, locale: Locale) => (locale === 'ar' ? place.name_ar : place.name_en);

export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`state-chip state-chip--${tone}`}>{children}</span>;
}

/** The state chips of a list, as links (?state=), from a fixed list. */
export function FilterChips<F extends string>({ filters, current, base, label, names }: { filters: readonly F[]; current: F; base: string; label: string; names: Record<F, string> }) {
  return (
    <div className="filter-chips" role="group" aria-label={label}>
      {filters.map((chip) => (
        <Link key={chip} prefetch={false} className="filter-chip" href={chip === 'all' ? base : `${base}?state=${chip}`} aria-current={chip === current ? 'true' : undefined}>
          {names[chip]}
        </Link>
      ))}
    </div>
  );
}

export function Loading({ text }: { text: string }) {
  return (
    <p role="status" aria-busy="true">
      {text}
    </p>
  );
}

export function LoadError({ title, retry, onRetry }: { title: string; retry: string; onRetry: () => void }) {
  return (
    <div className="notice notice--error" role="alert">
      <p>{title}</p>
      <button type="button" className="button button--secondary" onClick={onRetry}>
        {retry}
      </button>
    </div>
  );
}

/** Governorates with their wilayats and areas (GET /reference/locations, public reference data in both languages). */
export function useLocations() {
  const { state, store } = useSession();
  return useQuery({
    queryKey: businessKeys.locations,
    queryFn: async () => (await call(store.publicApi!.GET('/reference/locations'))).governorates,
    enabled: state.status === 'signedIn' && store.publicApi !== null,
    staleTime: Infinity,
  });
}

/** The maintenance service categories (GET /maintenance/categories, public). */
export function useCategories(enabled: boolean) {
  const { state, store } = useSession();
  return useQuery({
    queryKey: businessKeys.categories,
    queryFn: () => call(store.publicApi!.GET('/maintenance/categories')),
    enabled: enabled && state.status === 'signedIn' && store.publicApi !== null,
    staleTime: Infinity,
  });
}

/** The governorate holding a wilayat ('' when unknown). */
export function governorateOf(tree: Governorate[] | undefined, wilayatId: string): string {
  return tree?.find((governorate) => governorate.wilayats.some((wilayat) => wilayat.id === wilayatId))?.id ?? '';
}

export type TableRow = { id: string; href: string; title: string; cells: ReactNode[] };

/** A list as a table (cards below 600 px, as My listings): the first column links to the item. Text only. */
export function ItemTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: TableRow[] }) {
  return (
    <>
      <table className="listing-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <a href={row.href}>{row.title}</a>
              </td>
              {row.cells.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="listing-cards" aria-label={caption}>
        {rows.map((row) => (
          <li key={row.id} className="listing-card">
            <p className="listing-card__title">
              <a href={row.href}>{row.title}</a>
            </p>
            {row.cells.map((cell, i) => (
              <p key={i} className="listing-card__line">
                {columns[i + 1]}: {cell}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}

type ListTexts = { loading: string; loadError: string; retry: string; loadMore: string; moreError: string; emptyTitle: string; emptyBody: string; emptyFilterTitle: string };
type PagedQuery = {
  isPending: boolean;
  isError: boolean;
  data?: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  refetch: () => unknown;
  fetchNextPage: () => unknown;
};

/** The body of a paged list: loading, the error with a retry, empty (for this chip or at all), the table, load more. */
export function PagedTable({ query, texts, filtered, caption, columns, rows }: { query: PagedQuery; texts: ListTexts; filtered: boolean; caption: string; columns: string[]; rows: TableRow[] }) {
  if (query.isPending) return <Loading text={texts.loading} />;
  if (query.isError && !query.data) return <LoadError title={texts.loadError} retry={texts.retry} onRetry={() => void query.refetch()} />;
  if (rows.length === 0 && !query.hasNextPage) {
    return (
      <div className="empty-state">
        <h2>{filtered ? texts.emptyFilterTitle : texts.emptyTitle}</h2>
        {!filtered && <p>{texts.emptyBody}</p>}
      </div>
    );
  }
  return (
    <>
      {rows.length > 0 && <ItemTable caption={caption} columns={columns} rows={rows} />}
      {query.isFetchNextPageError && (
        <p className="notice notice--error" role="alert">
          {texts.moreError}
        </p>
      )}
      {query.hasNextPage && (
        <button type="button" className="button button--secondary" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? texts.loading : texts.loadMore}
        </button>
      )}
    </>
  );
}
