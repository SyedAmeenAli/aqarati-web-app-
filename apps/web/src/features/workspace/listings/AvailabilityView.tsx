'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { call } from '../../../api/client';
import { ApiError } from '../../../api/errors';
import type { components } from '../../../api/generated/openapi';
import { WeekCalendar } from '../../../components/calendar/WeekCalendar';
import { formatCount, formatDayTime } from '../../../lib/format';
import { addDays, formatDayLabel, formatTime, formatWeekday, isDay, muscatDay, muscatInstant, weekdayOf, weekStartOf, type Day } from '../../../lib/muscat-time';
import { queryKeys } from '../../../state/query';
import { useSession } from '../../../state/session';
import { IntentKeys } from '../intent';
import {
  addProblemOf,
  checkSlots,
  MAX_DAYS_AHEAD,
  MAX_REPEAT_WEEKS,
  maxInRowFor,
  planSlots,
  removeProblemOf,
  SLOT_LENGTHS,
  type AddProblem,
  type PlanProblem,
  type RemoveProblem,
  type SlotPlan,
} from './availability';
import { stageOf } from './model';

type Slot = components['schemas']['AvailabilitySlot'];
type Entry = Slot & { id: string; startsAt: string };

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
/** The host's requests waiting for an answer: one page, filtered to this listing (the API has no listing filter). */
const REQUESTS_LIMIT = 100;

/** The clock, read when the page opens, every minute and when times are sent (never during a render). */
const now = () => Date.now();
const CLOCK_TICK_MS = 60_000;

const minutesOf = (time: string) => {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/**
 * The viewing times of one of the caller's listings (W6): GET /properties/{id}/availability for one week in Muscat
 * time (the shared WeekCalendar), Add times (POST, all or nothing, one Idempotency-Key per intent) and remove a time
 * nobody booked (DELETE), as the app's availability screen. Below, the viewing requests waiting on this listing.
 */
export function AvailabilityView({ id }: { id: string }) {
  const { state, store, locale, texts } = useSession();
  const api = store.api;
  const client = useQueryClient();
  const t = texts.workspace.availability;
  // The clock, read when the page opens (the day it shows first) and again every minute (which times have started).
  const [openedAt] = useState(() => now());
  const [clock, setClock] = useState(openedAt);
  useEffect(() => {
    const timer = setInterval(() => setClock(now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  const today = muscatDay(openedAt);
  const [weekStart, setWeekStart] = useState<Day>(() => weekStartOf(today));
  const [notice, setNotice] = useState<string | null>(null);
  const [removeProblem, setRemoveProblem] = useState<RemoveProblem | null>(null);
  const [removing, setRemoving] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const removeDialog = useRef<HTMLDialogElement>(null);
  const addDialog = useRef<HTMLDialogElement>(null);
  const addKeys = useRef(new IntentKeys());
  const [plan, setPlan] = useState<SlotPlan>(() => ({ day: addDays(today, 1), startMinutes: 9 * 60, length: 30, inRow: 1, repeat: false, weekdays: [], weeks: 1 }));
  const [startText, setStartText] = useState('09:00');
  const [addProblem, setAddProblem] = useState<PlanProblem | AddProblem | null>(null);

  const signedIn = state.status === 'signedIn' && api !== null;
  const from = muscatInstant(weekStart, 0).toISOString();
  const to = muscatInstant(addDays(weekStart, 7), 0).toISOString();
  const listing = useQuery({
    queryKey: queryKeys.ownListing(id),
    queryFn: () => call(api!.GET('/properties/{property_id}', { params: { path: { property_id: id } } })),
    enabled: signedIn,
  });
  // Owner scope first: the week and the requests are read only once the API has answered with the owner view.
  const owned = signedIn && !!listing.data?.owner_view;
  const slots = useQuery({
    queryKey: queryKeys.availability(id, from),
    queryFn: () => call(api!.GET('/properties/{property_id}/availability', { params: { path: { property_id: id }, query: { from, to } } })),
    enabled: owned,
  });
  const requests = useQuery({
    queryKey: queryKeys.hostRequests,
    queryFn: () => call(api!.GET('/me/viewings', { params: { query: { role: 'host', state: 'requested', limit: REQUESTS_LIMIT } } })),
    enabled: owned,
  });
  if (state.status !== 'signedIn') return null;

  const view = listing.data?.owner_view;
  const gone = (listing.isError && listing.error instanceof ApiError && listing.error.status === 404) || (listing.data && !view);
  const live = view ? stageOf(view) === 'live' : false;
  const back = `/${locale}/workspace/listings/${id}`;

  if (gone) {
    const m = texts.workspace.manage;
    return (
      <section aria-labelledby="availability-title">
        <p>
          <a href={`/${locale}/workspace/listings`}>{m.back}</a>
        </p>
        <h1 id="availability-title">{m.notAvailable}</h1>
        <p>{m.notAvailableBody}</p>
      </section>
    );
  }

  if (listing.isPending) {
    return (
      <p role="status" aria-busy="true">
        {t.loading}
      </p>
    );
  }
  if (!view) {
    return (
      <section aria-labelledby="availability-title">
        <p>
          <a href={back}>{t.back}</a>
        </p>
        <h1 id="availability-title">{t.title}</h1>
        <div className="notice notice--error" role="alert">
          <p>{texts.workspace.manage.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void listing.refetch()}>
            {t.retry}
          </button>
        </div>
      </section>
    );
  }

  const entries: Entry[] = (slots.data?.items ?? []).map((slot) => ({ ...slot, id: slot.slot_id, startsAt: slot.starts_at }));
  const waiting = (requests.data?.items ?? []).filter((viewing) => viewing.property.id === id);

  function askRemove(entry: Entry) {
    setRemoving(entry);
    setRemoveProblem(null);
    removeDialog.current?.showModal();
  }

  async function confirmRemove() {
    const entry = removing;
    removeDialog.current?.close();
    if (!entry || busy) return;
    setBusy(true);
    setNotice(null);
    setRemoveProblem(null);
    try {
      await call(api!.DELETE('/properties/{property_id}/availability/{slot_id}', { params: { path: { property_id: id, slot_id: entry.slot_id } } }));
      setNotice(t.removed);
    } catch (error) {
      setRemoveProblem(removeProblemOf(error));
    } finally {
      setBusy(false);
      setRemoving(null);
      void client.invalidateQueries({ queryKey: queryKeys.availabilityAll(id) });
    }
  }

  function openAdd() {
    setAddProblem(null);
    addDialog.current?.showModal();
  }

  const fitted = { ...plan, inRow: Math.min(plan.inRow, maxInRowFor(plan.startMinutes, plan.length)) };
  const planned = planSlots(fitted);

  async function submitAdd(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = checkSlots(planned, now());
    if (found) {
      setAddProblem(found);
      return;
    }
    setBusy(true);
    setAddProblem(null);
    setNotice(null);
    const key = addKeys.current.keyFor(JSON.stringify(planned));
    try {
      const answer = await call(
        api!.POST('/properties/{property_id}/availability', {
          params: { path: { property_id: id }, header: { 'Idempotency-Key': key } },
          body: { slots: planned },
        }),
      );
      addKeys.current.settle({ keep: false });
      addDialog.current?.close();
      setNotice(t.added.replace('{count}', formatCount(answer.items.length, locale)));
      // Show the week of the first new time.
      setWeekStart(weekStartOf(fitted.day));
    } catch (error) {
      const problem = addProblemOf(error);
      addKeys.current.settle({ keep: problem === 'unknown' });
      setAddProblem(problem);
    } finally {
      setBusy(false);
      void client.invalidateQueries({ queryKey: queryKeys.availabilityAll(id) });
    }
  }

  const lastDay = addDays(today, MAX_DAYS_AHEAD);
  const maxInRow = maxInRowFor(plan.startMinutes, plan.length);

  return (
    <article className="availability" aria-labelledby="availability-title">
      <p>
        <a href={back}>{t.back}</a>
      </p>
      <h1 id="availability-title">{t.title}</h1>
      <p className="availability__listing">{listing.data?.title}</p>
      <p className="hint">{t.intro}</p>

      {/* Always on the page, so the text put into it is announced. */}
      <div className="status-slot" role="status">
        {notice && <p className="notice">{notice}</p>}
      </div>
      {listing.isError && (
        // A read again of the listing that failed: what is shown is the last answer.
        <div className="notice notice--error">
          <p>{texts.workspace.manage.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void listing.refetch()}>
            {t.retry}
          </button>
        </div>
      )}
      {removeProblem && (
        <p className="notice notice--error" role="alert">
          {removeProblem === 'hadViewing' ? t.hadViewing : removeProblem === 'gone' ? t.gone : t.removeFailed}
        </p>
      )}

      {!live ? (
        <p className="notice">{t.notLive}</p>
      ) : (
        <p className="actions">
          <button type="button" className="button" disabled={busy} onClick={openAdd}>
            {t.add}
          </button>
          <span className="hint">{t.aheadNote}</span>
        </p>
      )}

      {slots.isError ? (
        <div className="notice notice--error" role="alert">
          <p>{t.loadError}</p>
          <button type="button" className="button button--secondary" onClick={() => void slots.refetch()}>
            {t.retry}
          </button>
        </div>
      ) : (
        <div aria-busy={slots.isPending}>
          <WeekCalendar
            weekStart={weekStart}
            entries={entries}
            onWeekChange={(next) => {
              setWeekStart(next);
              setNotice(null);
            }}
            canGoBack={weekStart > weekStartOf(today)}
            canGoForward={weekStart < weekStartOf(lastDay)}
            locale={locale}
            texts={texts.calendar}
            renderEntry={(entry, day) => {
              const time = formatTime(entry.starts_at, locale);
              const range = texts.calendar.timeRange.replace('{start}', time).replace('{end}', formatTime(entry.ends_at, locale));
              return (
                <span className="slot">
                  <span className="slot__time">{range}</span>
                  <span className={`state-chip state-chip--${entry.booked ? 'pending' : 'success'}`}>{entry.booked ? t.booked : t.free}</span>
                  {/* As the app: a booked time and a time that has started cannot be removed. */}
                  {!entry.booked && live && Date.parse(entry.starts_at) > clock && (
                    <button
                      type="button"
                      className="button button--secondary button--small"
                      disabled={busy}
                      aria-label={t.removeSlot.replace('{day}', formatDayLabel(day, locale)).replace('{time}', time)}
                      onClick={() => askRemove(entry)}
                    >
                      ×
                    </button>
                  )}
                </span>
              );
            }}
          />
        </div>
      )}

      <section aria-labelledby="requests-title" className="availability__requests">
        <h2 id="requests-title">{t.requestsTitle}</h2>
        {requests.isError ? (
          <p className="notice notice--error">{t.requestsError}</p>
        ) : requests.isPending ? (
          <p aria-busy="true">{texts.workspace.listings.loading}</p>
        ) : waiting.length === 0 ? (
          <p className="hint">{t.requestsEmpty}</p>
        ) : (
          <ul className="activity-list">
            {waiting.map((viewing) => (
              <li key={viewing.id} className="activity-row">
                <a href={`/${locale}/viewings/${viewing.id}`}>
                  {t.requestLine.replace('{time}', formatDayTime(viewing.slot.starts_at, locale)).replace('{name}', viewing.other_party.display_name)}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <dialog ref={removeDialog} className="confirm-dialog" aria-labelledby="remove-title" aria-describedby="remove-body">
        <h2 id="remove-title">{t.removeTitle}</h2>
        <p id="remove-body">
          {removing
            ? t.removeBody.replace('{day}', formatDayLabel(muscatDay(removing.starts_at), locale)).replace('{time}', formatTime(removing.starts_at, locale))
            : ''}
        </p>
        <div className="actions">
          <button type="button" className="button button--danger" onClick={() => void confirmRemove()}>
            {t.removeConfirm}
          </button>
          <button type="button" className="button button--secondary" onClick={() => removeDialog.current?.close()}>
            {t.removeKeep}
          </button>
        </div>
      </dialog>

      <dialog ref={addDialog} className="confirm-dialog" aria-labelledby="add-title">
        <form className="form" onSubmit={(event) => void submitAdd(event)}>
          <h2 id="add-title">{t.add}</h2>
          <label className="field">
            {t.day}
            <input
              type="date"
              required
              min={today}
              max={lastDay}
              value={plan.day}
              onChange={(event) => {
                if (isDay(event.target.value)) setPlan({ ...plan, day: event.target.value });
              }}
            />
          </label>
          <label className="field">
            {t.start}
            <input
              type="time"
              required
              step={300}
              value={startText}
              onChange={(event) => {
                setStartText(event.target.value);
                const minutes = minutesOf(event.target.value);
                if (minutes !== null) setPlan({ ...plan, startMinutes: minutes });
              }}
            />
          </label>
          <label className="field">
            {t.length}
            <select value={plan.length} onChange={(event) => setPlan({ ...plan, length: Number(event.target.value) })}>
              {SLOT_LENGTHS.map((length) => (
                <option key={length} value={length}>
                  {t.minutes.replace('{minutes}', formatCount(length, locale))}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t.inRow}
            <input
              type="number"
              required
              min={1}
              max={maxInRow}
              value={plan.inRow}
              onChange={(event) => setPlan({ ...plan, inRow: Math.max(1, Math.min(maxInRow, Number(event.target.value) || 1)) })}
            />
          </label>
          <label className="field field--check">
            <input type="checkbox" checked={plan.repeat} onChange={(event) => setPlan({ ...plan, repeat: event.target.checked, weekdays: plan.weekdays.length ? plan.weekdays : [weekdayOf(plan.day)] })} />
            {t.repeat}
          </label>
          {plan.repeat && (
            <>
              <fieldset className="choice-group choice-group--row">
                <legend>{t.repeatOn}</legend>
                {WEEKDAYS.map((weekday) => (
                  <label key={weekday} className="field field--check">
                    <input
                      type="checkbox"
                      checked={plan.weekdays.includes(weekday)}
                      onChange={(event) =>
                        setPlan({ ...plan, weekdays: event.target.checked ? [...plan.weekdays, weekday].sort() : plan.weekdays.filter((day) => day !== weekday) })
                      }
                    />
                    {formatWeekday(weekday, locale)}
                  </label>
                ))}
              </fieldset>
              <label className="field">
                {t.weeks}
                <select value={plan.weeks} onChange={(event) => setPlan({ ...plan, weeks: Number(event.target.value) })}>
                  {Array.from({ length: MAX_REPEAT_WEEKS }, (_, i) => i + 1).map((weeks) => (
                    <option key={weeks} value={weeks}>
                      {formatCount(weeks, locale)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <p className="hint">{t.summary.replace('{count}', formatCount(planned.length, locale))}</p>
          {addProblem && (
            <p className="notice notice--error" role="alert">
              {t.problems[addProblem]}
            </p>
          )}
          <div className="actions">
            <button type="submit" className="button" disabled={busy}>
              {busy ? t.sending : t.add}
            </button>
            <button type="button" className="button button--secondary" onClick={() => addDialog.current?.close()}>
              {t.cancel}
            </button>
          </div>
        </form>
      </dialog>
    </article>
  );
}
