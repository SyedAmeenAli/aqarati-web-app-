'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { ApiClient } from '../../api/client';
import type { Locale } from '../../lib/locale';
import type { Messages } from '../../lib/messages';
import { queryKeys } from '../../state/query';
import { reviewOfTarget, type ReviewTarget } from './model';
import { readMyReviews } from './my-reviews';
import { ReviewForm } from './ReviewForm';

/**
 * "Write a review" of a page whose item the API lets the caller review (a completed booking, a confirmed engagement
 * inside its window). A target the caller already reviewed (one review per reviewer and target, as the app's index)
 * links to that review instead. After sending: thanks, "Visible after review", and the link to it.
 */
export function WriteReview({ api, locale, texts, target, name }: { api: ApiClient; locale: Locale; texts: Messages['review']; target: ReviewTarget; name: string }) {
  const [open, setOpen] = useState(false);
  const [written, setWritten] = useState<string | null>(null);
  // The user's own reviews: not kept in memory once the page is left (gcTime 0).
  const mine = useQuery({ queryKey: queryKeys.myReviews, queryFn: () => readMyReviews(api), gcTime: 0 });
  const reviewHref = (id: string) => `/${locale}/reviews/${id}`;

  if (written) {
    return (
      <section className="review-slot" aria-label={texts.yours}>
        <div className="status-slot" role="status">
          <p className="notice">{texts.thanks}</p>
        </div>
        <p>
          <span className="state-chip state-chip--pending">{texts.states.pending_moderation}</span> <span className="hint">{texts.visibleAfterReview}</span>
        </p>
        <p>
          <a href={reviewHref(written)}>{texts.openYours}</a>
        </p>
      </section>
    );
  }
  // Until the caller's reviews are known, nothing is offered (a second review of a target is refused anyway).
  if (mine.isPending) return null;
  const existing = mine.data ? reviewOfTarget(mine.data, target.kind, target.targetId) : null;
  if (existing) {
    return (
      <p className="review-slot">
        <a className="button button--secondary" href={reviewHref(existing.id)}>
          {texts.openYours}
        </a>
      </p>
    );
  }
  if (!open) {
    return (
      <p className="review-slot">
        <button type="button" className="button" onClick={() => setOpen(true)}>
          {texts.write}
        </button>
      </p>
    );
  }
  return <ReviewForm api={api} locale={locale} texts={texts} mode={{ kind: 'write', target, name }} onDone={({ id }) => setWritten(id)} onCancel={() => setOpen(false)} />;
}
