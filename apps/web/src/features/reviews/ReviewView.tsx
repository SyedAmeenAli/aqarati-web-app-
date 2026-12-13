'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { RatingStars } from '../../components/public/RatingStars';
import { formatDay } from '../../lib/format';
import { queryKeys } from '../../state/query';
import { useSession } from '../../state/session';
import { stateTone } from '../activity/model';
import { withoutContactDetails } from '../professionals/text';
import { visibleAfterReview, type MyReview } from './model';
import { findMyReview } from './my-reviews';
import { ReviewForm } from './ReviewForm';

/**
 * The caller's own review (`/<l>/reviews/[id]`), the target of review notifications and emails (P5-D2) and of
 * Activity's Edit: what it is about, the stars and the text, its moderation state ("Visible after review" while it
 * waits; why it was removed) and Edit, which sends the version read and puts it back in moderation. `?edit=1` opens
 * the form at once. Someone else's review, or an unknown id, is "no longer available".
 */
export function ReviewView({ id, initialEdit = false }: { id: string; initialEdit?: boolean }) {
  const { state, store, locale, texts } = useSession();
  const api = store.api;
  const client = useQueryClient();
  const v = texts.review;
  const [editing, setEditing] = useState(initialEdit);
  const [saved, setSaved] = useState(false);
  const signedIn = state.status === 'signedIn' && api !== null;
  // The review text is the user's own words: not kept in memory once the page is left (gcTime 0).
  const review = useQuery({ queryKey: queryKeys.review(id), queryFn: () => findMyReview(api!, id), enabled: signedIn, staleTime: 0, gcTime: 0 });

  if (state.status !== 'signedIn' || !api) return null;
  const back = (
    <p>
      <a href={`/${locale}/activity?tab=reviews`}>{v.back}</a>
    </p>
  );
  if (review.isPending) {
    return (
      <p role="status" aria-busy="true">
        {v.loading}
      </p>
    );
  }
  if (review.isError && !review.data) {
    return (
      <section aria-labelledby="review-title">
        {back}
        <h1 id="review-title">{v.pageTitle}</h1>
        <div className="notice notice--error" role="alert">
          <p>{v.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void review.refetch()}>
            {v.retry}
          </button>
        </div>
      </section>
    );
  }
  const data = review.data;
  if (!data) {
    return (
      <section aria-labelledby="review-title">
        {back}
        <h1 id="review-title">{v.notAvailable}</h1>
        <p>{v.notAvailableBody}</p>
      </section>
    );
  }

  const removed = data.state === 'removed';
  const states = v.states as Record<string, string>;
  return (
    <article className="booking" aria-labelledby="review-title">
      {back}
      <p className="hint">{v.pageTitle}</p>
      <h1 id="review-title">{v.about.replace('{name}', withoutContactDetails(data.target.name))}</h1>
      <div className="status-slot" role="status">
        {saved ? <p className="notice">{v.saved}</p> : null}
      </div>
      <dl className="viewing__facts">
        <dt>{v.starsLabel}</dt>
        <dd>
          <RatingStars rating={data.stars} locale={locale} label={texts.cards.rating} />
        </dd>
        <dt>{v.comment}</dt>
        <dd>
          <span className="profile__text" dir="auto">
            {data.comment}
          </span>
        </dd>
        <dt>{texts.bookingPage.status}</dt>
        <dd>
          <span className={`state-chip state-chip--${stateTone(data.state)}`}>{Object.hasOwn(states, data.state) ? states[data.state] : texts.activity.unknownState}</span>
          {visibleAfterReview(data.state) ? <span className="viewing__outcome">{v.visibleAfterReview}</span> : null}
          {data.edited_at ? <span className="viewing__outcome">{v.edited}</span> : null}
        </dd>
        <dt>{v.writtenOn}</dt>
        <dd>{formatDay(data.created_at, locale)}</dd>
      </dl>
      {removed ? (
        <div className="notice notice--warning">
          <p>{v.removedReason}</p>
          <p>{v.removedBody}</p>
        </div>
      ) : null}
      {!removed && !editing ? (
        <p className="actions">
          <button type="button" className="button" onClick={() => setEditing(true)}>
            {v.edit}
          </button>
        </p>
      ) : null}
      {!removed && editing ? (
        <ReviewForm
          key={data.version}
          api={api}
          locale={locale}
          texts={v}
          mode={{ kind: 'edit', review: data }}
          onCancel={() => setEditing(false)}
          onChanged={() => void review.refetch()}
          onDone={({ review: next }) => {
            if (next) client.setQueryData<MyReview | null>(queryKeys.review(id), next);
            setEditing(false);
            setSaved(true);
          }}
        />
      ) : null}
    </article>
  );
}
