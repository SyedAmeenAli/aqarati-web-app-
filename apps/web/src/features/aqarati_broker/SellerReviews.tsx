'use client';

import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '../../components/public/EmptyState';
import type { Locale } from '../../lib/locale';
import { loadReviews, MoreReviews } from '../professionals/MoreLists';
import type { PublicReview } from '../professionals/read';
import type { ReviewTexts } from '../professionals/ReviewList';
import { usePublicApi } from '../professionals/use-pager';

type Texts = ReviewTexts & {
  loadMore: string;
  loading: string;
  loadError: string;
  retry: string;
  emptyTitle: string;
  emptyBody: string;
  error: string;
};

type State = { kind: 'loading' } | { kind: 'failed' } | { kind: 'done'; items: PublicReview[]; nextCursor: string | null };

/**
 * A broker's seller reviews, read in the browser from the public API (GET /sellers/{grant_id}/reviews), then "load
 * more" like the other review lists. The page HTML carries none of them. A failure says so and can be retried; without
 * the public API the section says it cannot load them.
 */
export function SellerReviews({
  locale,
  grantId,
  config,
  texts,
  ratingLabel,
  reportHref,
  pageSize,
}: {
  locale: Locale;
  grantId: string;
  config: { apiBaseUrl: string | null; buildId: string };
  texts: Texts;
  ratingLabel: string;
  reportHref: string;
  pageSize: number;
}) {
  const api = usePublicApi(config, locale);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState({ kind: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  useEffect(() => {
    if (!api) return;
    let current = true;
    loadReviews(api, { kind: 'seller', id: grantId }, pageSize).then(
      (page) => current && setState(Array.isArray(page?.items) ? { kind: 'done', items: page.items, nextCursor: page.next_cursor ?? null } : { kind: 'failed' }),
      () => current && setState({ kind: 'failed' }),
    );
    return () => {
      current = false;
    };
  }, [api, grantId, pageSize, attempt]);

  if (!api) return <p className="notice">{texts.error}</p>;
  if (state.kind === 'loading') {
    return (
      <p role="status" className="load-more__status">
        {texts.loading}
      </p>
    );
  }
  if (state.kind === 'failed') {
    return (
      <div className="load-more">
        <p role="status" className="notice notice--error">
          {texts.error}
        </p>
        <button type="button" className="button button--secondary" onClick={retry}>
          {texts.retry}
        </button>
      </div>
    );
  }
  if (state.items.length === 0) return <EmptyState title={texts.emptyTitle} body={texts.emptyBody} headingLevel={3} />;
  return <MoreReviews locale={locale} source={{ kind: 'seller', id: grantId }} first={state.items} nextCursor={state.nextCursor} config={config} texts={texts} ratingLabel={ratingLabel} reportHref={reportHref} pageSize={pageSize} />;
}
