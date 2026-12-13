'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { call } from '../../../api/client';
import { formatDay } from '../../../lib/format';
import { useSession } from '../../../state/session';
import { withoutContactDetails } from '../../professionals/text';
import { stateName } from '../business';
import { businessKeys, Chip, FilterChips, PagedTable, useCategories } from '../parts';
import { BOOKING_FILTERS, bookingTone, type BookingFilter } from './model';

/** Provider bookings (W6): GET /me/bookings?as=provider, upcoming dates first, ?state= chips, load more. */
export function BookingsView({ filter }: { filter: BookingFilter }) {
  const { state, store, locale, texts } = useSession();
  const t = texts.workspace.bookings;
  const common = texts.workspace.common;
  const categories = useCategories(true);
  const query = useInfiniteQuery({
    queryKey: businessKeys.bookings(filter),
    queryFn: ({ pageParam }) =>
      call(
        store.api!.GET('/me/bookings', {
          params: { query: { as: 'provider', limit: 25, ...(filter === 'all' ? {} : { state: filter }), ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: state.status === 'signedIn' && store.api !== null,
  });
  if (state.status !== 'signedIn') return null;
  const category = (key: string) => {
    const found = categories.data?.find((candidate) => candidate.key === key);
    return found ? (locale === 'ar' ? found.name_ar : found.name_en) : key;
  };
  const rows = (query.data?.pages.flatMap((page) => page.items) ?? []).map((item) => ({
    id: item.id,
    href: `/${locale}/workspace/bookings/${item.id}`,
    title: withoutContactDetails(item.requester.display_name),
    cells: [
      category(item.category),
      `${formatDay(item.date, locale)} · ${t.windows[item.preferred_window as keyof typeof t.windows] ?? ''}`,
      <Chip key="state" tone={bookingTone(item.state)}>
        {stateName(t.states, item.state, common.unknownState)}
      </Chip>,
    ],
  }));
  return (
    <section aria-labelledby="bookings-title">
      <h1 id="bookings-title">{t.title}</h1>
      <p className="hint">{t.subtitle}</p>
      <FilterChips filters={BOOKING_FILTERS} current={filter} base={`/${locale}/workspace/bookings`} label={common.filtersLabel} names={t.filters} />
      <PagedTable
        query={query}
        texts={{ ...common, emptyTitle: t.emptyTitle, emptyBody: t.emptyBody }}
        filtered={filter !== 'all'}
        caption={t.caption}
        columns={[t.columns.requester, t.columns.service, t.columns.when, t.columns.state]}
        rows={rows}
      />
    </section>
  );
}
