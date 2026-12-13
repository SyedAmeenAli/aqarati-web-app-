'use client';

import { useCallback } from 'react';
import { call, type ApiClient } from '../../api/client';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { LoadMoreControl } from './LoadMoreControl';
import { ProjectList } from './ProjectList';
import type { PublicReview, ProjectSummary } from './read';
import { ReviewList, type ReviewTexts } from './ReviewList';
import { useFocusNewRows, usePager, usePublicApi } from './use-pager';

// The lists of a profile after their first page: the next page is read with the cursor the API gave.

type Config = { apiBaseUrl: string | null; buildId: string };
type LoadTexts = { loadMore: string; loading: string; loadError: string; retry: string };

/** Whose published reviews: a firm's, a maintenance provider's or a seller's (an Aqarati Broker, by grant id). */
export type ReviewSource = { kind: 'professional' | 'provider' | 'seller'; id: string };

/** A page of a review source; the first page without a cursor. */
export function loadReviews(api: ApiClient, source: ReviewSource, limit: number, cursor?: string) {
  const query = { limit, ...(cursor ? { cursor } : {}) };
  switch (source.kind) {
    case 'professional':
      return call(api.GET('/professionals/{professional_id}/reviews', { params: { path: { professional_id: source.id }, query } }));
    case 'provider':
      return call(api.GET('/maintenance/providers/{provider_id}/reviews', { params: { path: { provider_id: source.id }, query } }));
    case 'seller':
      return call(api.GET('/sellers/{grant_id}/reviews', { params: { path: { grant_id: source.id }, query } }));
  }
}

export function MoreReviews({
  locale,
  source,
  first,
  nextCursor,
  config,
  texts,
  ratingLabel,
  reportHref,
  pageSize,
}: {
  locale: Locale;
  source: ReviewSource;
  first: PublicReview[];
  nextCursor: string | null;
  config: Config;
  texts: ReviewTexts & LoadTexts;
  ratingLabel: string;
  reportHref: string;
  pageSize: number;
}) {
  const api = usePublicApi(config, locale);
  const { kind, id } = source;
  const load = useCallback(async (cursor: string) => (api ? loadReviews(api, { kind, id }, pageSize, cursor) : { items: [], next_cursor: null }), [api, kind, id, pageSize]);
  const pager = usePager<PublicReview>({ items: first, nextCursor, load: api ? load : null, id: (review) => review.id, resetKey: `${kind}:${id}` });
  const focus = useFocusNewRows(pager.items.length, pager.loading);
  return (
    <>
      <ReviewList items={pager.items} locale={locale} texts={texts} ratingLabel={ratingLabel} reportHref={reportHref} listRef={focus.listRef} />
      <LoadMoreControl
        hasMore={pager.nextCursor !== null}
        loading={pager.loading}
        failed={pager.failed}
        onMore={() => {
          focus.mark();
          void pager.more();
        }}
        texts={texts}
      />
    </>
  );
}

export function MoreProjects({
  locale,
  firmId,
  first,
  nextCursor,
  config,
  texts,
  types,
  pageSize,
}: {
  locale: Locale;
  firmId: string;
  first: ProjectSummary[];
  nextCursor: string | null;
  config: Config;
  texts: Messages['professionals'];
  types: Messages['listing']['types'];
  pageSize: number;
}) {
  const api = usePublicApi(config, locale);
  const load = useCallback(
    async (cursor: string) =>
      api ? call(api.GET('/professionals/{professional_id}/projects', { params: { path: { professional_id: firmId }, query: { cursor, limit: pageSize } } })) : { items: [], next_cursor: null },
    [api, firmId, pageSize],
  );
  const pager = usePager<ProjectSummary>({ items: first, nextCursor, load: api ? load : null, id: (project) => project.id, resetKey: firmId });
  const focus = useFocusNewRows(pager.items.length, pager.loading);
  return (
    <>
      <ProjectList items={pager.items} locale={locale} types={types} label={texts.representativeImage} listRef={focus.listRef} />
      <LoadMoreControl
        hasMore={pager.nextCursor !== null}
        loading={pager.loading}
        failed={pager.failed}
        onMore={() => {
          focus.mark();
          void pager.more();
        }}
        texts={texts}
      />
    </>
  );
}
