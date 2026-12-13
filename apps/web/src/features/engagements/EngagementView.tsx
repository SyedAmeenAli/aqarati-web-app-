'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { call, type ApiClient } from '../../api/client';
import { formatDay } from '../../lib/format';
import { findInPages } from '../../lib/lookup';
import { queryKeys } from '../../state/query';
import { useSession } from '../../state/session';
import { stateTone } from '../activity/model';
import { ConfirmDialog } from '../bookings/ConfirmDialog';
import { READ_AGAIN, cancelProblemOf, type CancelProblem } from '../bookings/model';
import { withoutContactDetails } from '../professionals/text';
import { WriteReview } from '../reviews/WriteReview';
import { LOOKUP_PAGE_SIZE, LOOKUP_PAGES, canCancelEngagement, canReviewEngagement, shownEngagementState, type Engagement } from './model';

const CLOCK_TICK_MS = 60_000;

function findEngagement(api: ApiClient, id: string): Promise<Engagement | null> {
  return findInPages(
    (cursor) => call(api.GET('/me/engagements', { params: { query: { as: 'client', limit: LOOKUP_PAGE_SIZE, ...(cursor ? { cursor } : {}) } } })),
    id,
    LOOKUP_PAGES,
  );
}

/**
 * One engagement the caller requested (`/<l>/engagements/[id]`), the target of Activity rows, engagement
 * notifications and emails (a professional's own open the workspace inbox): the company, the note, the state with
 * its line (waiting until, review until, how it ended), Cancel while it waits (asked first; the contract's only client
 * action) and Write a review inside the review window. A cancel refused because it changed reads it again.
 */
export function EngagementView({ id }: { id: string }) {
  const { state, store, locale, texts } = useSession();
  const api = store.api;
  const client = useQueryClient();
  const e = texts.engagementPage;
  const [clock, setClock] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<CancelProblem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const signedIn = state.status === 'signedIn' && api !== null;
  // The note is the user's own words: not kept in memory once the page is left (gcTime 0).
  const engagement = useQuery({ queryKey: queryKeys.engagement(id), queryFn: () => findEngagement(api!, id), enabled: signedIn, staleTime: 0, gcTime: 0 });

  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  if (state.status !== 'signedIn' || !api) return null;
  const back = (
    <p>
      <a href={`/${locale}/activity?tab=engagements`}>{e.back}</a>
    </p>
  );
  if (engagement.isPending) {
    return (
      <p role="status" aria-busy="true">
        {e.loading}
      </p>
    );
  }
  if (engagement.isError && !engagement.data) {
    return (
      <section aria-labelledby="engagement-title">
        {back}
        <h1 id="engagement-title">{e.title}</h1>
        <div className="notice notice--error" role="alert">
          <p>{e.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void engagement.refetch()}>
            {e.retry}
          </button>
        </div>
      </section>
    );
  }
  const data = engagement.data;
  if (!data || problem === 'gone') {
    return (
      <section aria-labelledby="engagement-title">
        {back}
        <h1 id="engagement-title">{e.notAvailable}</h1>
        <p>{e.notAvailableBody}</p>
      </section>
    );
  }

  async function cancel() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setDone(false);
    try {
      const next = await call(api!.PATCH('/engagements/{engagement_id}', { params: { path: { engagement_id: id } }, body: { action: 'cancel' } }));
      client.setQueryData<Engagement | null>(queryKeys.engagement(id), next);
      setDone(true);
    } catch (error) {
      const found = cancelProblemOf(error);
      setProblem(found);
      if (READ_AGAIN.has(found)) void engagement.refetch();
    } finally {
      setBusy(false);
      void client.invalidateQueries({ queryKey: ['activity'] });
    }
  }

  const shown = shownEngagementState(data, clock);
  // Names are shown as the public pages show them: without contact details.
  const professionalName = withoutContactDetails(data.professional.name);
  const states = texts.activity.engagementStates as Record<string, string>;
  const chip = Object.hasOwn(states, shown) ? states[shown]! : texts.activity.unknownState;
  const day = (iso: string) => formatDay(iso, locale);
  const line = (() => {
    switch (shown) {
      case 'requested':
        return e.lines.requested.replace('{day}', day(data.expires_at));
      case 'confirmed':
        return data.review_until && Date.parse(data.review_until) > clock ? e.lines.confirmed.replace('{day}', day(data.review_until)) : e.lines.confirmedClosed;
      case 'declined':
      case 'cancelled':
      case 'expired':
        return e.lines[shown];
      default:
        return e.lines.unknown;
    }
  })();

  return (
    <article className="booking" aria-labelledby="engagement-title">
      {back}
      <p className="hint">{e.title}</p>
      <h1 id="engagement-title">{professionalName}</h1>
      <div className="status-slot" role="status">
        {done ? <p className="notice">{e.cancelled}</p> : null}
      </div>
      {problem ? (
        <p className="notice notice--error" role="alert">
          {e.problems[problem]}
        </p>
      ) : null}

      <dl className="viewing__facts">
        <dt>{e.requestedOn}</dt>
        <dd>{day(data.created_at)}</dd>
        <dt>{e.status}</dt>
        <dd>
          <span className={`state-chip state-chip--${stateTone(shown)}`}>{chip}</span>
          {line !== chip ? <span className="viewing__outcome">{line}</span> : null}
        </dd>
      </dl>

      {data.note && data.note.trim() ? (
        <section aria-labelledby="engagement-note-title">
          <h2 id="engagement-note-title">{e.note}</h2>
          <p className="profile__text" dir="auto">
            {data.note.trim()}
          </p>
        </section>
      ) : null}

      <p className="actions">
        <a className="button button--secondary" href={`/${locale}/professionals/${data.professional.id}`}>
          {e.viewCompany}
        </a>
        {canCancelEngagement(data, clock) ? (
          <button type="button" className="button button--secondary button--danger" aria-disabled={busy || undefined} onClick={() => dialog.current?.showModal()}>
            {e.cancel}
          </button>
        ) : null}
      </p>

      {canReviewEngagement(data, clock) ? (
        <WriteReview api={api} locale={locale} texts={texts.review} target={{ kind: 'professional', targetId: data.professional.id, referenceId: data.id }} name={professionalName} />
      ) : null}

      <ConfirmDialog
        ref={dialog}
        title={e.cancelTitle}
        body={e.cancelBody.replace('{name}', professionalName)}
        confirm={e.cancelConfirm}
        keep={e.cancelKeep}
        onConfirm={() => void cancel()}
      />
    </article>
  );
}
