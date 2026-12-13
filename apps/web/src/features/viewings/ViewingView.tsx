'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { call } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { components } from '../../api/generated/openapi';
import { WeekCalendar } from '../../components/calendar/WeekCalendar';
import { formatDayLabel, muscatDay, weekStartOf, type Day } from '../../lib/muscat-time';
import { queryKeys } from '../../state/query';
import { useSession } from '../../state/session';
import { stateTone } from '../activity/model';
import { telHref } from '../contact/contact';
import { bookingWeek, lastBookableWeek } from './booking';
import { slotLabel, slotRange } from './BookViewing';
import { CANCEL_REASONS, READ_AGAIN, viewingActions, viewingProblemOf, type Viewing, type ViewingAction, type ViewingCancelReason, type ViewingProblem } from './model';

type Slot = components['schemas']['AvailabilitySlot'];
type Entry = Slot & { id: string; startsAt: string };

const CLOCK_TICK_MS = 60_000;

/**
 * One viewing of the caller (`/<l>/viewings/[id]`), the target of Activity rows, viewing notifications and emails:
 * GET /viewings/{id}, then the actions the caller's side is offered now (model.ts). Each change is one PATCH with
 * the version last read; a refusal that means the viewing changed (ILLEGAL_TRANSITION, VERSION_MISMATCH, SLOT_TAKEN,
 * 403) says so and reads it again. The other party's phone appears only when the API sends it (confirmed or
 * completed, decision D81).
 */
export function ViewingView({ id }: { id: string }) {
  const { state, store, locale, texts } = useSession();
  const api = store.api;
  const client = useQueryClient();
  const v = texts.viewing;
  const [clock, setClock] = useState(() => Date.now());
  const [busy, setBusy] = useState<ViewingAction | null>(null);
  const [done, setDone] = useState<ViewingAction | null>(null);
  const [problem, setProblem] = useState<ViewingProblem | null>(null);
  const [pending, setPending] = useState<'decline' | 'cancel' | null>(null);
  const [reason, setReason] = useState<ViewingCancelReason | ''>('');
  const [newSlot, setNewSlot] = useState<Slot | null>(null);
  const [weekStart, setWeekStart] = useState<Day>(() => weekStartOf(muscatDay(Date.now())));
  const [rescheduling, setRescheduling] = useState(false);
  const reasonDialog = useRef<HTMLDialogElement>(null);
  const rescheduleDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const signedIn = state.status === 'signedIn' && api !== null;
  const viewing = useQuery({
    queryKey: queryKeys.viewing(id),
    queryFn: () => call(api!.GET('/viewings/{viewing_id}', { params: { path: { viewing_id: id } } })),
    enabled: signedIn,
    // The other party's phone comes with a confirmed viewing: dropped from the cache as soon as the page is left.
    gcTime: 0,
  });
  const range = bookingWeek(weekStart);
  const free = useQuery({
    queryKey: queryKeys.availability(viewing.data?.property.id ?? '', range.from),
    queryFn: () =>
      call(api!.GET('/properties/{property_id}/availability', { params: { path: { property_id: viewing.data!.property.id }, query: range } })),
    enabled: signedIn && rescheduling && !!viewing.data,
    staleTime: 0,
  });

  if (state.status !== 'signedIn') return null;
  const back = (
    <p>
      <a href={`/${locale}/activity`}>{v.back}</a>
    </p>
  );
  const gone = problem === 'gone' || (viewing.isError && viewing.error instanceof ApiError && (viewing.error.status === 404 || viewing.error.status === 403));
  if (gone) {
    return (
      <section aria-labelledby="viewing-title">
        {back}
        <h1 id="viewing-title">{v.notAvailable}</h1>
        <p>{v.notAvailableBody}</p>
      </section>
    );
  }
  if (viewing.isPending) {
    return (
      <p role="status" aria-busy="true">
        {v.loading}
      </p>
    );
  }
  const data = viewing.data;
  if (!data) {
    return (
      <section aria-labelledby="viewing-title">
        {back}
        <h1 id="viewing-title">{v.title}</h1>
        <div className="notice notice--error" role="alert">
          <p>{v.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void viewing.refetch()}>
            {v.retry}
          </button>
        </div>
      </section>
    );
  }

  const offered = viewingActions(data, clock);
  const today = muscatDay(clock);

  async function act(action: ViewingAction, extra: { slot_id?: string; reason?: ViewingCancelReason } = {}) {
    if (busy || !data) return;
    setBusy(action);
    setProblem(null);
    setDone(null);
    try {
      const next = await call(api!.PATCH('/viewings/{viewing_id}', { params: { path: { viewing_id: id } }, body: { action, version: data.version, ...extra } }));
      client.setQueryData<Viewing>(queryKeys.viewing(id), next);
      setDone(action);
    } catch (error) {
      const found = viewingProblemOf(error, action);
      setProblem(found);
      if (READ_AGAIN.has(found)) void viewing.refetch();
    } finally {
      setBusy(null);
      void client.invalidateQueries({ queryKey: ['activity'] });
      void client.invalidateQueries({ queryKey: queryKeys.hostRequests });
    }
  }

  function start(action: ViewingAction) {
    if (action === 'decline' || action === 'cancel') {
      setPending(action);
      setReason('');
      reasonDialog.current?.showModal();
    } else if (action === 'reschedule') {
      setNewSlot(null);
      setRescheduling(true);
      rescheduleDialog.current?.showModal();
    } else {
      void act(action);
    }
  }

  const when = slotRange(data.slot, locale, texts.calendar.timeRange);
  const outcome =
    data.state === 'declined' ? v.outcome.declined : data.state === 'cancelled' && data.cancelled_by ? v.outcome[data.cancelled_by] : null;
  const phone = data.other_party.phone_e164;
  const tel = phone ? telHref(phone) : null;
  const choices: Entry[] = (free.data?.items ?? [])
    .filter((slot) => !slot.booked && slot.slot_id !== data.slot.slot_id && Date.parse(slot.starts_at) > clock)
    .map((slot) => ({ ...slot, id: slot.slot_id, startsAt: slot.starts_at }));

  return (
    <article className="viewing" aria-labelledby="viewing-title">
      {back}
      <h1 id="viewing-title">{v.title}</h1>
      <div className="status-slot" role="status">
        {done ? <p className="notice">{v.done[done]}</p> : null}
      </div>
      {problem ? (
        <p className="notice notice--error" role="alert">
          {v.problems[problem as Exclude<ViewingProblem, 'gone'>]}
        </p>
      ) : null}

      <dl className="viewing__facts">
        <dt>{v.listing}</dt>
        <dd>
          <a href={`/${locale}/properties/${data.property.id}`}>{data.property.title}</a>
        </dd>
        <dt>{v.when}</dt>
        <dd>
          {formatDayLabel(muscatDay(data.slot.starts_at), locale)} · {when} <span className="hint">{v.zone}</span>
        </dd>
        <dt>{v.state}</dt>
        <dd>
          <span className={`state-chip state-chip--${stateTone(data.state)}`}>{v.states[data.state]}</span>
          {outcome ? <span className="viewing__outcome">{outcome}</span> : null}
          {data.cancel_reason ? <span className="viewing__outcome">{v.reasonLine.replace('{reason}', v.reasons[data.cancel_reason])}</span> : null}
        </dd>
        <dt>{v.roles[data.my_role]}</dt>
        <dd>
          {data.other_party.display_name}
          {phone && tel ? (
            <>
              {' · '}
              <bdi dir="ltr">{phone}</bdi>{' '}
              <a className="button button--secondary button--small" href={tel}>
                {v.call}
              </a>
            </>
          ) : null}
        </dd>
      </dl>

      <section aria-labelledby="viewing-actions-title" className="viewing__actions">
        <h2 id="viewing-actions-title">{v.actionsTitle}</h2>
        {offered.length === 0 ? (
          <p className="hint">{v.noActions}</p>
        ) : (
          <p className="actions">
            {offered.map((action) => (
              <button
                key={action}
                type="button"
                className={action === 'cancel' || action === 'decline' ? 'button button--secondary' : 'button'}
                aria-disabled={busy !== null}
                onClick={() => start(action)}
              >
                {busy === action ? v.sending : v.actions[action]}
              </button>
            ))}
          </p>
        )}
      </section>

      <dialog ref={reasonDialog} className="confirm-dialog" aria-labelledby="reason-title">
        <form
          className="form"
          method="dialog"
          onSubmit={(event) => {
            event.preventDefault();
            reasonDialog.current?.close();
            if (pending) void act(pending, reason ? { reason } : {});
          }}
        >
          <h2 id="reason-title">{pending === 'decline' ? v.declineTitle : v.cancelTitle}</h2>
          <label className="field">
            {v.reason}
            <select value={reason} onChange={(event) => setReason(event.target.value as ViewingCancelReason | '')}>
              <option value="">{v.noReason}</option>
              {CANCEL_REASONS.map((code) => (
                <option key={code} value={code}>
                  {v.reasons[code]}
                </option>
              ))}
            </select>
          </label>
          <div className="actions">
            <button type="submit" className="button button--danger">
              {pending ? v.actions[pending] : ''}
            </button>
            <button type="button" className="button button--secondary" onClick={() => reasonDialog.current?.close()}>
              {v.keep}
            </button>
          </div>
        </form>
      </dialog>

      <dialog ref={rescheduleDialog} className="confirm-dialog confirm-dialog--wide" aria-labelledby="reschedule-title" onClose={() => setRescheduling(false)}>
        <h2 id="reschedule-title">{v.rescheduleTitle}</h2>
        <p className="hint">{texts.booking.zone}</p>
        {free.isError ? (
          <p className="notice notice--error">{texts.booking.loadError}</p>
        ) : (
          <div aria-busy={free.isPending}>
            <WeekCalendar
              variant="grid"
              headingLevel={3}
              weekStart={weekStart}
              entries={choices}
              onWeekChange={(next) => {
                setWeekStart(next);
                setNewSlot(null);
              }}
              canGoBack={weekStart > weekStartOf(today)}
              canGoForward={weekStart < lastBookableWeek(today)}
              locale={locale}
              texts={texts.calendar}
              renderEntry={(entry) => {
                const chosen = newSlot?.slot_id === entry.slot_id;
                return (
                  <button
                    type="button"
                    className={`slot-choice${chosen ? ' slot-choice--chosen' : ''}`}
                    aria-pressed={chosen}
                    aria-label={slotLabel(entry.starts_at, locale, texts.booking.slot, slotRange(entry, locale, texts.calendar.timeRange))}
                    onClick={() => setNewSlot(entry)}
                  >
                    {slotRange(entry, locale, texts.calendar.timeRange)}
                  </button>
                );
              }}
            />
          </div>
        )}
        <div className="actions">
          <button
            type="button"
            className="button"
            aria-disabled={!newSlot}
            onClick={() => {
              if (!newSlot) return;
              rescheduleDialog.current?.close();
              void act('reschedule', { slot_id: newSlot.slot_id });
            }}
          >
            {v.rescheduleConfirm}
          </button>
          <button type="button" className="button button--secondary" onClick={() => rescheduleDialog.current?.close()}>
            {v.close}
          </button>
        </div>
      </dialog>
    </article>
  );
}
