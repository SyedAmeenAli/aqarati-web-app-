'use client';

import { useQuery } from '@tanstack/react-query';
import { Fragment, useRef, useState, type FormEvent } from 'react';
import { call } from '../../../api/client';
import { formatDay } from '../../../lib/format';
import { useSession } from '../../../state/session';
import { withoutContactDetails } from '../../professionals/text';
import { findInPages, stateName } from '../business';
import { businessKeys, Chip, LoadError, Loading, useCategories } from '../parts';
import { useItemAction } from '../use-item-action';
import { amountOmr, bookingActions, bookingTone, type Booking, type BookingAction } from './model';

/**
 * One maintenance booking of the company (/workspace/bookings/<id>), as the provider: the contract has no single GET,
 * so it is found among the caller's bookings as provider. The actions follow the state (updateBooking); complete may
 * carry the amount the customer paid. The requester's own view is /bookings/<id> (src/features/bookings, T324). The
 * notes are the requester's own words: not kept in memory once the page is left (gcTime 0).
 */
export function BookingView({ id }: { id: string }) {
  const { state, store, locale, texts } = useSession();
  const t = texts.workspace.bookings;
  const common = texts.workspace.common;
  const api = store.api;
  const dialog = useRef<HTMLDialogElement>(null);
  const [asked, setAsked] = useState<BookingAction | null>(null);
  const [amount, setAmount] = useState('');
  const key = businessKeys.booking(id);
  const categories = useCategories(true);
  const item = useQuery({
    queryKey: key,
    queryFn: async () => {
      const found = await findInPages((cursor) => call(api!.GET('/me/bookings', { params: { query: { as: 'provider', limit: 100, ...(cursor ? { cursor } : {}) } } })), id);
      return found?.my_role === 'provider' ? found : null;
    },
    enabled: state.status === 'signedIn' && api !== null,
    gcTime: 0,
  });
  const action = useItemAction<Booking, BookingAction>(key, 'bookings');
  if (state.status !== 'signedIn') return null;
  if (item.isPending) return <Loading text={common.loading} />;
  if (item.isError && !item.data) return <LoadError title={common.loadError} retry={common.retry} onRetry={() => void item.refetch()} />;
  const booking = item.data;
  const back = (
    <p>
      <a href={`/${locale}/workspace/bookings`}>{t.back}</a>
    </p>
  );
  if (!booking) {
    return (
      <section aria-labelledby="booking-title">
        {back}
        <h1 id="booking-title">{t.notAvailable}</h1>
        <p>{t.notAvailableBody}</p>
      </section>
    );
  }
  const actions = bookingActions(booking);
  const paid = amountOmr(amount);
  const send = (chosen: BookingAction, amountOmrValue: string | null = null) =>
    void action.run(chosen, () =>
      call(
        api!.PATCH('/maintenance/bookings/{booking_id}', {
          params: { path: { booking_id: id } },
          body: amountOmrValue === null ? { action: chosen } : { action: chosen, amount_omr: amountOmrValue },
        }),
      ),
    );
  const ask = (chosen: BookingAction) => {
    setAsked(chosen);
    setAmount('');
    dialog.current?.showModal();
  };
  const confirmAsked = (event: FormEvent) => {
    event.preventDefault();
    if (!asked || !paid.ok) return;
    dialog.current?.close();
    send(asked, asked === 'complete' ? paid.value : null);
  };
  const found = categories.data?.find((candidate) => candidate.key === booking.category);
  const facts: [string, string][] = [
    [t.columns.service, found ? (locale === 'ar' ? found.name_ar : found.name_en) : booking.category],
    [t.provider, withoutContactDetails(booking.provider.name)],
    [t.columns.requester, withoutContactDetails(booking.requester.display_name)],
    [t.columns.when, `${formatDay(booking.date, locale)} · ${t.windows[booking.preferred_window as keyof typeof t.windows] ?? ''}`],
  ];
  if (booking.cancelled_by) facts.push([t.cancelledBy, t.actors[booking.cancelled_by as keyof typeof t.actors] ?? '']);

  return (
    <article className="listing-manage" aria-labelledby="booking-title">
      {back}
      <p className="hint">{t.detailTitle}</p>
      <h1 id="booking-title">{withoutContactDetails(booking.requester.display_name)}</h1>
      <p className="listing-manage__chips">
        <Chip tone={bookingTone(booking.state)}>{stateName(t.states, booking.state, common.unknownState)}</Chip>
      </p>
      <div className="status-slot" role="status">
        {action.done && <p className="notice">{t.done[action.done]}</p>}
      </div>
      {action.problem && (
        <p className="notice notice--error" role="alert">
          {common.problems[action.problem]}
        </p>
      )}
      <dl className="listing-manage__facts">
        {facts.map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </Fragment>
        ))}
      </dl>
      {booking.notes && (
        <section aria-labelledby="booking-notes">
          <h2 id="booking-notes">{t.notes}</h2>
          <p>{booking.notes}</p>
        </section>
      )}
      <section aria-labelledby="booking-actions">
        <h2 id="booking-actions">{common.actions}</h2>
        {actions.length === 0 ? (
          <p className="hint">{common.noActions}</p>
        ) : (
          <div className="actions">
            {actions.map((chosen) => (
              <button
                key={chosen}
                type="button"
                className={chosen === 'confirm' ? 'button' : 'button button--secondary'}
                disabled={action.busy}
                onClick={() => (chosen === 'confirm' ? send(chosen) : ask(chosen))}
              >
                {t.actions[chosen]}
              </button>
            ))}
          </div>
        )}
      </section>
      <dialog ref={dialog} className="confirm-dialog" aria-labelledby="booking-ask">
        <form onSubmit={confirmAsked}>
          <h2 id="booking-ask">{asked ? t.ask[asked] : ''}</h2>
          {asked === 'complete' && (
            <label className="field">
              {t.amountLabel}
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={amount}
                aria-invalid={!paid.ok || undefined}
                aria-describedby="booking-amount-help"
                onChange={(event) => setAmount(event.target.value)}
              />
              <span id="booking-amount-help" className="hint">
                {paid.ok ? t.amountHelp : t.amountInvalid}
              </span>
            </label>
          )}
          <div className="actions">
            <button type="submit" className="button" disabled={action.busy || !paid.ok}>
              {asked ? t.actions[asked] : ''}
            </button>
            <button type="button" className="button button--secondary" onClick={() => dialog.current?.close()}>
              {common.keep}
            </button>
          </div>
        </form>
      </dialog>
    </article>
  );
}
