'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { call } from '../../../api/client';
import { formatDay } from '../../../lib/format';
import { useSession } from '../../../state/session';
import { withoutContactDetails } from '../../professionals/text';
import { stateName } from '../business';
import { businessKeys, Chip, FilterChips, PagedTable } from '../parts';
import { ENGAGEMENT_FILTERS, engagementTone, type EngagementFilter } from './model';

/** Engagements (W6, firms): GET /me/engagements?as=professional, newest first, ?state= chips, load more. */
export function EngagementsView({ filter }: { filter: EngagementFilter }) {
  const { state, store, locale, texts } = useSession();
  const t = texts.workspace.engagements;
  const common = texts.workspace.common;
  const query = useInfiniteQuery({
    queryKey: businessKeys.engagements(filter),
    queryFn: ({ pageParam }) =>
      call(
        store.api!.GET('/me/engagements', {
          params: { query: { as: 'professional', limit: 25, ...(filter === 'all' ? {} : { state: filter }), ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: state.status === 'signedIn' && store.api !== null,
  });
  if (state.status !== 'signedIn') return null;
  const rows = (query.data?.pages.flatMap((page) => page.items) ?? []).map((item) => ({
    id: item.id,
    href: `/${locale}/workspace/engagements/${item.id}`,
    title: withoutContactDetails(item.client.display_name),
    cells: [
      formatDay(item.created_at, locale),
      <Chip key="state" tone={engagementTone(item.state)}>
        {stateName(t.states, item.state, common.unknownState)}
      </Chip>,
      item.state === 'requested' ? t.expiresOn.replace('{date}', formatDay(item.expires_at, locale)) : item.review_until ? t.reviewUntil.replace('{date}', formatDay(item.review_until, locale)) : common.none,
    ],
  }));
  return (
    <section aria-labelledby="engagements-title">
      <h1 id="engagements-title">{t.title}</h1>
      <p className="hint">{t.subtitle}</p>
      <FilterChips filters={ENGAGEMENT_FILTERS} current={filter} base={`/${locale}/workspace/engagements`} label={common.filtersLabel} names={t.filters} />
      <PagedTable
        query={query}
        texts={{ ...common, emptyTitle: t.emptyTitle, emptyBody: t.emptyBody }}
        filtered={filter !== 'all'}
        caption={t.caption}
        columns={[t.columns.client, t.columns.requested, t.columns.state, t.columns.next]}
        rows={rows}
      />
    </section>
  );
}
