'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { call, type ApiClient } from '../../api/client';
import { formatDay } from '../../lib/format';
import { findInPages } from '../../lib/lookup';
import { queryKeys } from '../../state/query';
import { useSession } from '../../state/session';
import { stateTone } from '../activity/model';
import { categoryNames } from '../maintenance/categories';
import { withoutContactDetails } from '../professionals/text';
import { WriteReview } from '../reviews/WriteReview';
import { ConfirmDialog } from './ConfirmDialog';
import {
  LOOKUP_PAGE_SIZE,
  LOOKUP_PAGES,
  READ_AGAIN,
  bookingOutcome,
  bookingTimeline,
  canCancelBooking,
  canReviewBooking,
  cancelProblemOf,
  type Booking,
  type CancelProblem,
} from './model';

/** The booking, from the caller's requester list first, then its provider list (a provider opening a notification). */
async function findBooking(api: ApiClient, id: string): Promise<Booking | null> {
  for (const side of ['requester', 'provider'] as const) {
    const found = await findInPages(
      (cursor) => call(api.GET('/me/bookings', { params: { query: { as: side, limit: LOOKUP_PAGE_SIZE, ...(cursor ? { cursor } : {}) } } })),
      id,
      LOOKUP_PAGES,
    );
    if (found) return found;
  }
  return null;
}

/**
 * One booking of the caller (`/<l>/bookings/[id]`), the target of Activity rows, booking notifications and emails: the
 * provider, the service, the day and window (Muscat), the status timeline and what it means, the notes, Cancel while
 * the API allows it (asked first), and Write a review once completed. A cancel refused because the booking changed
 * (ILLEGAL_TRANSITION, 403) or left without an answer reads it again. A provider member sees it without actions
 * and a link to its workspace page, /workspace/bookings/<id> (T328).
 */
export function BookingView({ id }: { id: string }) {
  const { state, store, locale, texts } = useSession();
  const api = store.api;
  const client = useQueryClient();
  const b = texts.bookingPage;
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<CancelProblem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const signedIn = state.status === 'signedIn' && api !== null;
  // The notes are the user's own words: not kept in memory once the page is left (gcTime 0).
  const booking = useQuery({ queryKey: queryKeys.booking(id), queryFn: () => findBooking(api!, id), enabled: signedIn, staleTime: 0, gcTime: 0 });
  const categories = useQuery({
    queryKey: queryKeys.serviceCategories,
    queryFn: () => call(api!.GET('/maintenance/categories')),
    enabled: signedIn,
    staleTime: 10 * 60_000,
  });

  if (state.status !== 'signedIn' || !api) return null;
  const back = (
    <p>
      <a href={`/${locale}/activity?tab=bookings`}>{b.back}</a>
    </p>
  );
  if (booking.isPending) {
    return (
      <p role="status" aria-busy="true">
        {b.loading}
      </p>
    );
  }
  if (booking.isError && !booking.data) {
    return (
      <section aria-labelledby="booking-title">
        {back}
        <h1 id="booking-title">{b.title}</h1>
        <div className="notice notice--error" role="alert">
          <p>{b.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void booking.refetch()}>
            {b.retry}
          </button>
        </div>
      </section>
    );
  }
  const data = booking.data;
  if (!data || problem === 'gone') {
    return (
      <section aria-labelledby="booking-title">
        {back}
        <h1 id="booking-title">{b.notAvailable}</h1>
        <p>{b.notAvailableBody}</p>
      </section>
    );
  }

  async function cancel() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setDone(false);
    try {
      const next = await call(api!.PATCH('/maintenance/bookings/{booking_id}', { params: { path: { booking_id: id } }, body: { action: 'cancel' } }));
      client.setQueryData<Booking | null>(queryKeys.booking(id), next);
      setDone(true);
    } catch (error) {
      const found = cancelProblemOf(error);
      setProblem(found);
      if (READ_AGAIN.has(found)) void booking.refetch();
    } finally {
      setBusy(false);
      void client.invalidateQueries({ queryKey: ['activity'] });
    }
  }

  const names = categoryNames(categories.data ?? [], locale);
  const outcome = bookingOutcome(data);
  const slotWindow = Object.hasOwn(texts.providerBooking.windows, data.preferred_window) ? texts.providerBooking.windows[data.preferred_window] : '';
  const providerSide = data.my_role === 'provider';
  // Names are shown as the public pages show them: without contact details.
  const providerName = withoutContactDetails(data.provider.name);
  const states = texts.activity.bookingStates as Record<string, string>;
  const stepStatus = { done: b.stepDone, current: b.stepCurrent, todo: b.stepTodo };

  return (
    <article className="booking" aria-labelledby="booking-title">
      {back}
      <p className="hint">{b.title}</p>
      <h1 id="booking-title">{providerName}</h1>
      <div className="status-slot" role="status">
        {done ? <p className="notice">{b.cancelled}</p> : null}
      </div>
      {problem ? (
        <p className="notice notice--error" role="alert">
          {b.problems[problem]}
        </p>
      ) : null}

      <dl className="viewing__facts">
        <dt>{b.service}</dt>
        <dd>{names[data.category] ?? data.category}</dd>
        <dt>{b.when}</dt>
        <dd>{b.whenValue.replace('{day}', formatDay(`${data.date}T08:00:00Z`, locale)).replace('{window}', slotWindow)}</dd>
        <dt>{b.status}</dt>
        <dd>
          <span className={`state-chip state-chip--${stateTone(data.state)}`}>{Object.hasOwn(states, data.state) ? states[data.state] : texts.activity.unknownState}</span>
        </dd>
      </dl>

      <ol className="timeline" aria-label={b.timeline}>
        {bookingTimeline(data).map(({ step, status }) => (
          <li key={step} className={`timeline__step timeline__step--${status}`} aria-current={status === 'current' ? 'step' : undefined}>
            <span className="timeline__dot" aria-hidden="true" />
            <span>{b.steps[step]}</span>
            <span className="visually-hidden"> ({stepStatus[status]})</span>
          </li>
        ))}
      </ol>

      <div className={`notice${outcome === 'cancelledBySystem' ? ' notice--warning' : ''}`}>
        <p>{b.outcome[outcome]}</p>
        {outcome === 'cancelledBySystem' ? <p>{b.outcome.cancelledBySystemBody}</p> : null}
      </div>

      {providerSide ? (
        <>
          <p>{b.requester.replace('{name}', withoutContactDetails(data.requester.display_name))}</p>
          <p className="hint">{b.providerSide}</p>
          <p>
            <a href={`/${locale}/workspace/bookings/${data.id}`}>{b.openWorkspace}</a>
          </p>
        </>
      ) : null}

      {/* The requester's notes, shown to both sides as the app shows them (the contract returns them to both). */}
      {data.notes && data.notes.trim() ? (
        <section aria-labelledby="booking-notes-title">
          <h2 id="booking-notes-title">{providerSide ? b.requesterNotes : b.notes}</h2>
          <p className="profile__text" dir="auto">
            {data.notes.trim()}
          </p>
        </section>
      ) : null}

      <p className="actions">
        {!providerSide ? (
          <a className="button button--secondary" href={`/${locale}/maintenance/providers/${data.provider.id}`}>
            {b.viewProvider}
          </a>
        ) : null}
        {canCancelBooking(data) ? (
          <button type="button" className="button button--secondary button--danger" aria-disabled={busy || undefined} onClick={() => dialog.current?.showModal()}>
            {b.cancel}
          </button>
        ) : null}
      </p>

      {canReviewBooking(data) ? (
        <WriteReview api={api} locale={locale} texts={texts.review} target={{ kind: 'provider', targetId: data.provider.id, referenceId: data.id }} name={providerName} />
      ) : null}

      <ConfirmDialog ref={dialog} title={b.cancelTitle} body={b.cancelBody} confirm={b.cancelConfirm} keep={b.cancelKeep} onConfirm={() => void cancel()} />
    </article>
  );
}
