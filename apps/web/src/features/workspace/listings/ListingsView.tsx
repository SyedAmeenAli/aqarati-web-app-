'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { call } from '../../../api/client';
import type { components } from '../../../api/generated/openapi';
import { formatCount, formatDay, formatPrice } from '../../../lib/format';
import type { Locale } from '../../../lib/locale';
import type { Messages } from '../../../lib/messages';
import { queryKeys } from '../../../state/query';
import { useSession } from '../../../state/session';
import { changeState, filterQuery, keepsRow, LISTING_FILTERS, stageOf, stageTone, viasOf, type ListingFilter } from './model';

type Item = components['schemas']['MyPropertyItem'];

const PAGE_SIZE = 25;
/** "Changes pending" is filtered in the browser: larger pages find them sooner. */
const CHANGES_PAGE_SIZE = 100;

/** What every row and card shows, in the page language. Text only: user text is never HTML. */
function rowOf(item: Item, texts: Messages, locale: Locale) {
  const t = texts.workspace;
  const view = item.owner_view;
  const stage = stageOf(view);
  const change = changeState(view);
  const type = texts.listing.types[item.property_type as keyof Messages['listing']['types']] ?? '';
  const purpose = texts.listing.purposes[item.listing_type as keyof Messages['listing']['purposes']] ?? '';
  return {
    href: `/${locale}/workspace/listings/${item.id}`,
    title: item.title,
    type: [type, purpose].filter(Boolean).join(' · '),
    price: formatPrice(item.price, locale),
    stage,
    stageLabel: t.stages[stage],
    tone: stageTone(stage),
    change: change === 'pending' ? t.listings.changeInReview : change === 'refused' ? t.listings.changeRefused : null,
    changeTone: change === 'refused' ? 'danger' : 'pending',
    expires: view.expires_at ? formatDay(view.expires_at, locale) : null,
    leads: typeof view.lead_count_30d === 'number' ? formatCount(view.lead_count_30d, locale) : null,
  };
}

function Cover({ item, label }: { item: Item; label: string }) {
  // The published cover only: a listing without one shows the words (no owner photo is fetched here).
  return item.cover_image_url ? (
    // eslint-disable-next-line @next/next/no-img-element -- media host images; next/image adds an inline style the CSP blocks
    <img className="listing-table__cover" src={item.cover_image_url} alt="" width={96} height={72} loading="lazy" decoding="async" />
  ) : (
    <span className="listing-table__no-cover">{label}</span>
  );
}

/** My listings (W6): GET /me/properties as a table (cards below 600 px), state chips in the URL, load more. */
export function ListingsView({ filter }: { filter: ListingFilter }) {
  const { state, store, locale, texts } = useSession();
  const api = store.api;
  const t = texts.workspace.listings;
  const query = useInfiniteQuery({
    queryKey: queryKeys.myListings(filter),
    queryFn: ({ pageParam }) =>
      call(
        api!.GET('/me/properties', {
          params: { query: { ...filterQuery(filter), limit: filter === 'changes' ? CHANGES_PAGE_SIZE : PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: state.status === 'signedIn' && api !== null,
  });
  if (state.status !== 'signedIn') return null;

  const items = query.data?.pages.flatMap((page) => page.items).filter((item) => keepsRow(filter, item.owner_view)) ?? [];
  const rows = items.map((item) => ({ item, row: rowOf(item, texts, locale) }));
  const none = t.none;

  return (
    <section className="listings" aria-labelledby="listings-title">
      <h1 id="listings-title">{t.title}</h1>
      <p className="hint">{t.subtitle}</p>
      {viasOf(state.me.role_grants).length > 0 && (
        <p className="actions">
          <a className="button" href={`/${locale}/workspace/listings/new`}>
            {texts.workspace.listingForm.newListing}
          </a>
        </p>
      )}
      <div className="filter-chips" role="group" aria-label={t.filtersLabel}>
        {LISTING_FILTERS.map((chip) => (
          <Link
            key={chip}
            prefetch={false}
            className="filter-chip"
            href={chip === 'all' ? `/${locale}/workspace/listings` : `/${locale}/workspace/listings?state=${chip}`}
            aria-current={chip === filter ? 'true' : undefined}
          >
            {t.filters[chip]}
          </Link>
        ))}
      </div>

      {query.isPending ? (
        <p role="status" aria-busy="true">
          {t.loading}
        </p>
      ) : query.isError && !query.data ? (
        <div className="notice notice--error" role="alert">
          <p>
            <strong>{t.loadError}</strong>
          </p>
          <p>{t.loadErrorBody}</p>
          <button type="button" className="button button--secondary" onClick={() => void query.refetch()}>
            {t.retry}
          </button>
        </div>
      ) : rows.length === 0 && !query.hasNextPage ? (
        <div className="empty-state">
          <h2>{filter === 'all' ? t.emptyTitle : t.emptyFilterTitle}</h2>
          <p>{filter === 'all' ? t.emptyBody : t.emptyFilterBody}</p>
        </div>
      ) : (
        <>
          {rows.length === 0 && <p className="hint">{t.notFoundYet}</p>}
          {rows.length > 0 && (
            <>
              <table className="listing-table">
                <caption>{t.caption}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t.columns.cover}</th>
                    <th scope="col">{t.columns.title}</th>
                    <th scope="col">{t.columns.type}</th>
                    <th scope="col">{t.columns.price}</th>
                    <th scope="col">{t.columns.state}</th>
                    <th scope="col">{t.columns.changes}</th>
                    <th scope="col">{t.columns.expires}</th>
                    <th scope="col">{t.columns.leads}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ item, row }) => (
                    <tr key={item.id}>
                      <td>
                        <Cover item={item} label={t.noPhoto} />
                      </td>
                      <td>
                        <a href={row.href}>{row.title}</a>
                      </td>
                      <td>{row.type}</td>
                      <td className="listing-table__number">{row.price}</td>
                      <td>
                        <span className={`state-chip state-chip--${row.tone}`}>{row.stageLabel}</span>
                      </td>
                      <td>{row.change ? <span className={`state-chip state-chip--${row.changeTone}`}>{row.change}</span> : none}</td>
                      <td>{row.expires ?? none}</td>
                      <td className="listing-table__number">{row.leads ?? none}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="listing-cards" aria-label={t.caption}>
                {rows.map(({ item, row }) => (
                  <li key={item.id} className="listing-card">
                    <p className="listing-card__title">
                      <a href={row.href}>{row.title}</a>
                    </p>
                    <p className="listing-card__line">
                      {row.price} · {row.type}
                    </p>
                    <p className="listing-card__chips">
                      <span className={`state-chip state-chip--${row.tone}`}>{row.stageLabel}</span>
                      {row.change && <span className={`state-chip state-chip--${row.changeTone}`}>{row.change}</span>}
                    </p>
                    {row.expires && <p className="listing-card__line">{(row.stage === 'expired' ? t.expiredOn : t.expiresOn).replace('{date}', row.expires)}</p>}
                    {row.leads && <p className="listing-card__line">{t.leads.replace('{count}', row.leads)}</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {query.isRefetchError && (
            <div className="notice notice--error" role="alert">
              <p>{t.refreshError}</p>
              <button type="button" className="button button--secondary" onClick={() => void query.refetch()}>
                {t.retry}
              </button>
            </div>
          )}
          {query.isFetchNextPageError && (
            <p className="notice notice--error" role="alert">
              {t.moreError}
            </p>
          )}
          {query.hasNextPage && (
            <button type="button" className="button button--secondary" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
              {query.isFetchingNextPage ? t.loading : t.loadMore}
            </button>
          )}
        </>
      )}
    </section>
  );
}
